// Append-only event store with retract semantics and full projection rebuilds (PLAN.md §5.3-5.4).
import type { Database } from './database';
import { ENGINE_VERSION } from '@sanguine/engine';
import { rescoreLedger, updateLedger } from './ledger';
import { type EventRow, type NewEvent, validateEvent } from './events';
import { type Clock, uuidv7 } from './ids';
import { type Profile, project, type Projection } from './project';

/** Runs the re-score pass a moment after the write that wanted it, off the path of the tap (P8-56). Tests pass their own. */
export type Defer = (fn: () => void) => void;
const DEFAULT_DEFER: Defer = (fn) => { setTimeout(fn, 150); };

export class EventStore {
  constructor(private readonly db: Database, private readonly clock: Clock, private readonly defer: Defer = DEFAULT_DEFER) {}

  /** Rows an older engine scored that the last rebuild left for `rescoreLedger`. */
  private stale = 0;
  private pass: Promise<void> | undefined;

  /** Called after a write has committed: schedules one re-score pass, in its own transaction. At most one is waiting at a time. */
  private afterWrite(): void {
    if (this.stale === 0 || this.pass) return;
    this.pass = new Promise<void>((resolve) => {
      this.defer(() => {
        void (async () => {
          try {
            const p = project(await this.events(), await this.profile());
            this.stale = await this.db.transaction((tx) => rescoreLedger(tx, p, ENGINE_VERSION));
          } catch { /* derived data: the next write schedules it again */ } finally { this.pass = undefined; resolve(); }
        })();
      });
    });
  }

  /** Resolves when the scheduled re-score pass (if any) has finished. For tests and the dev tools. */
  async ledgerSettled(): Promise<void> { await this.pass; }

  private async deviceId(tx: Database): Promise<string> {
    const row = await tx.get<{ value: string }>("SELECT value FROM setting WHERE key = 'device_id'");
    if (row) return JSON.parse(row.value) as string;
    const id = uuidv7(this.clock.nowMs(), this.clock.randomBytes(10));
    await tx.run("INSERT INTO setting (key, value) VALUES ('device_id', ?)", [JSON.stringify(id)]);
    return id;
  }

  private async insert(tx: Database, e: NewEvent): Promise<EventRow> {
    const effective = validateEvent(e);
    if (e.retracts) {
      const target = await tx.get<{ id: string }>('SELECT id FROM event WHERE id = ?', [e.retracts]);
      if (!target) throw new Error(`cannot retract unknown event ${e.retracts}`);
    }
    const lamport = ((await tx.get<{ m: number | null }>('SELECT MAX(lamport) AS m FROM event'))?.m ?? 0) + 1;
    const row: EventRow = {
      id: uuidv7(this.clock.nowMs(), this.clock.randomBytes(10)), lamport, device_id: await this.deviceId(tx), recorded_at: this.clock.iso(),
      effective_day: effective, tz: this.clock.tz(), kind: e.kind, payload: JSON.stringify(e.payload), provenance: e.provenance ?? 'manual',
      source_app: e.source_app ?? null, external_id: e.external_id ?? null, retracts: e.retracts ?? null, schema_v: 1,
    };
    await tx.run(
      `INSERT INTO event (id, lamport, device_id, recorded_at, effective_day, tz, kind, payload, provenance, source_app, external_id, retracts, schema_v)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [row.id, row.lamport, row.device_id, row.recorded_at, row.effective_day, row.tz, row.kind, row.payload, row.provenance, row.source_app, row.external_id, row.retracts, row.schema_v],
    );
    return row;
  }

  private deferred = 0;
  private dirty = false;

  /** Writes events atomically and rebuilds the projections once (or once at the end of the enclosing `batch`). */
  async appendMany(events: NewEvent[]): Promise<EventRow[]> {
    const out = await this.db.transaction(async (tx) => {
      const rows: EventRow[] = [];
      for (const e of events) rows.push(await this.insert(tx, e));
      if (this.deferred > 0) this.dirty = true;
      else await this.rebuildIn(tx);
      return rows;
    });
    this.afterWrite();
    return out;
  }

  /** Many appends, one projection rebuild at the end (a health import appends hundreds of events; the log is always current, only the projection tables lag inside the batch). */
  // Projections are rebuilt once, after `fn` and outside its writes, so between the last append and the rebuild a reader
  // would see new events with old projections. Every caller refreshes the app state only after `batch` returns, so no
  // reader runs in that window today; a new reader of the projections must do the same (I-15, D-075).
  async batch<T>(fn: () => Promise<T>): Promise<T> {
    this.deferred++;
    try {
      return await fn();
    } finally {
      this.deferred--;
      if (this.deferred === 0 && this.dirty) {
        this.dirty = false;
        await this.rebuild();
      }
    }
  }
  async append(e: NewEvent): Promise<EventRow> {
    return (await this.appendMany([e]))[0] as EventRow;
  }

  /** Undo or delete: records a `retract` event for `eventId`. Retracting a retract restores its target. */
  async retract(eventId: string): Promise<EventRow> {
    const target = await this.db.get<{ effective_day: string }>('SELECT effective_day FROM event WHERE id = ?', [eventId]);
    if (!target) throw new Error(`cannot retract unknown event ${eventId}`);
    return this.append({ kind: 'retract', payload: {}, retracts: eventId, effective_day: target.effective_day });
  }

  async events(): Promise<EventRow[]> {
    return this.db.all<EventRow>('SELECT * FROM event ORDER BY lamport, id');
  }

  async profile(): Promise<Profile> {
    const row = await this.db.get<{ value: string }>("SELECT value FROM setting WHERE key = 'profile'");
    return row ? (JSON.parse(row.value) as Profile) : {};
  }
  async setProfile(p: Profile): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.run("INSERT INTO setting (key, value) VALUES ('profile', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [JSON.stringify(p)]);
      await this.rebuildIn(tx);
    });
    this.afterWrite();
  }

  /** Engine inputs computed from the log (not from the projection tables), so they are always current. */
  async engineInputs(): Promise<Pick<Projection, 'history' | 'settings'>> {
    const { history, settings } = project(await this.events(), await this.profile());
    return { history, settings };
  }

  /** Rebuild inside an already open transaction (used by import). */
  async rebuildWithin(tx: Database): Promise<void> {
    await this.rebuildIn(tx);
    this.afterWrite();
  }

  /** Drops and replays every projection from the log. Idempotent. */
  async rebuild(): Promise<void> {
    await this.db.transaction((tx) => this.rebuildIn(tx));
    this.afterWrite();
  }

  private async rebuildIn(tx: Database): Promise<void> {
    const events = await tx.all<EventRow>('SELECT * FROM event ORDER BY lamport, id');
    const profileRow = await tx.get<{ value: string }>("SELECT value FROM setting WHERE key = 'profile'");
    const p = project(events, profileRow ? (JSON.parse(profileRow.value) as Profile) : {});
    for (const t of ['cycle', 'daily_log', 'biomarker', 'life_state']) await tx.run(`DELETE FROM ${t}`);
    for (const c of p.cycles)
      await tx.run('INSERT INTO cycle (id,start_day,end_day,next_start,length_days,bleed_days,quality,ov_day,ov_sd,ov_basis,luteal_days) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        [c.id, c.start_day, c.end_day, c.next_start, c.length_days, c.bleed_days, c.quality, c.ov_day, c.ov_sd, c.ov_basis, c.luteal_days]);
    for (const d of p.dailyLog)
      await tx.run('INSERT INTO daily_log (day,flow,flow_kind,clots,symptoms,sex,notes_cipher,updated_event,energy) VALUES (?,?,?,?,?,?,?,?,?)',
        [d.day, d.flow, d.flow_kind, d.clots, d.symptoms, d.sex, d.notes_cipher, d.updated_event, d.energy]);
    for (const b of p.biomarkers)
      await tx.run('INSERT INTO biomarker (id,day,type,value,measured_at,source,provenance,disturbed,event_id) VALUES (?,?,?,?,?,?,?,?,?)',
        [b.id, b.day, b.type, b.value, b.measured_at, b.source, b.provenance, b.disturbed, b.event_id]);
    for (const l of p.lifeStates)
      await tx.run('INSERT INTO life_state (id,kind,detail,from_day,until_day,event_id) VALUES (?,?,?,?,?,?)', [l.id, l.kind, l.detail, l.from_day, l.until_day, l.event_id]);
    this.stale = await updateLedger(tx, p, ENGINE_VERSION);
  }
}
