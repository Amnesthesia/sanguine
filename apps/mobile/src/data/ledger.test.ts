import { beforeEach, describe, expect, it } from 'vitest';
import type { Database } from './database';
import { ledgerRows, ledgerSummary, RESCORE_PER_PASS } from './ledger';
import type { Clock } from './ids';
import { migrate } from './migrate';
import { EventStore } from './store';
import { openTestDb } from './testDb';
import { ENGINE_VERSION } from '@sanguine/engine';

function clock(): Clock {
  let n = 0;
  return { nowMs: () => 1_700_000_000_000 + n++, iso: () => '2026-10-10T08:00:00+10:00', tz: () => 'Australia/Sydney', randomBytes: (k) => Uint8Array.from({ length: k }, (_, i) => (n + i) % 256) };
}
let db: Database;
let store: EventStore;
beforeEach(async () => { db = openTestDb(); await migrate(db); store = new EventStore(db, clock()); });
const start = (d: string) => store.append({ kind: 'flow', payload: { day: d, level: 'medium', flow_kind: 'period' } });
const scores = () => db.all<Record<string, unknown>>('SELECT * FROM prediction_score ORDER BY cycle_id');
const REGULAR = ['2026-06-01', '2026-06-29', '2026-07-28', '2026-08-25', '2026-09-23', '2026-10-21'];

describe('prediction-score ledger (PLAN.md §4.15)', () => {
  it('scores each closed cycle against the forecast issued on the day it started', async () => {
    for (const d of REGULAR) await start(d);
    const rows = await scores();
    expect(rows).toHaveLength(5); // five closed cycles; the open one is not scored
    expect(rows.map((r) => r.cycle_id)).toEqual(REGULAR.slice(0, 5).map((d) => `cyc-${d}`));
    const first = rows[0] as Record<string, unknown>;
    // first cycle: prior only (29.3 d) vs actual 28 d
    expect(first.predicted_day).toBe('2026-06-30');
    expect(first.actual_day).toBe('2026-06-29');
    expect(first.abs_error).toBe(1);
    expect(first.engine_version).toBe(ENGINE_VERSION);
    expect(first.in80).toBe(1);
    expect(first.confidence).toBe('low');
    expect(first.basis).toBe('calendar');
  });
  it('lo80 <= predicted <= hi80 on every row, and in80 agrees with the interval', async () => {
    for (const d of REGULAR) await start(d);
    for (const r of await scores()) {
      expect((r.lo80 as string) <= (r.predicted_day as string) && (r.predicted_day as string) <= (r.hi80 as string)).toBe(true);
      expect(r.in80 === 1).toBe((r.lo80 as string) <= (r.actual_day as string) && (r.actual_day as string) <= (r.hi80 as string));
    }
  });
  it('does not score suspect or excluded cycles', async () => {
    for (const d of ['2026-01-01', '2026-01-29', '2026-02-27', '2026-04-23', '2026-05-21', '2026-06-19', '2026-07-17']) await start(d);
    const ids = (await scores()).map((r) => r.cycle_id);
    expect(ids).not.toContain('cyc-2026-02-27'); // the 56-day cycle
    expect(ids).toContain('cyc-2026-01-01');
  });
  it('is stable: rebuilding with the same engine does not rewrite existing rows', async () => {
    for (const d of REGULAR) await start(d);
    await db.run("UPDATE prediction_score SET abs_error = 99 WHERE cycle_id = 'cyc-2026-06-01'");
    await store.rebuild();
    expect((await scores())[0]?.abs_error).toBe(99);
  });
  it('a row scored by an older engine is re-scored by the running one, still from what was known when the cycle started (D-162)', async () => {
    for (const d of REGULAR) await start(d);
    const before = (await scores())[0];
    await db.run("UPDATE prediction_score SET engine_version = '0.0.1', abs_error = 99 WHERE cycle_id = 'cyc-2026-06-01'");
    await store.rebuild();
    await store.ledgerSettled();
    const row = (await scores())[0];
    expect(row?.engine_version).toBe(ENGINE_VERSION);
    expect(row?.abs_error).toBe(before?.abs_error);
    expect(row?.predicted_day).toBe(before?.predicted_day);
  });
  it('re-scores old-engine rows a few per pass, newest first, so the first entry after an update stays quick (D-162)', async () => {
    let d = '2025-01-01';
    for (let i = 0; i < RESCORE_PER_PASS + 4; i++) { await start(d); const n = new Date(`${d}T00:00:00Z`); n.setUTCDate(n.getUTCDate() + 28 + (i % 3)); d = n.toISOString().slice(0, 10); }
    await db.run("UPDATE prediction_score SET engine_version = '0.0.1'");
    const total = (await scores()).length;
    await store.rebuild();
    await store.ledgerSettled();
    const after = await db.all<{ engine_version: string }>('SELECT engine_version FROM prediction_score ORDER BY actual_day DESC');
    expect(after.slice(0, RESCORE_PER_PASS).every((r) => r.engine_version === ENGINE_VERSION)).toBe(true);
    expect(after.slice(RESCORE_PER_PASS).every((r) => r.engine_version === '0.0.1')).toBe(true);
    expect(total).toBeGreaterThan(RESCORE_PER_PASS);
    await store.rebuild();
    await store.ledgerSettled();
    expect((await scores()).every((r) => r.engine_version === ENGINE_VERSION)).toBe(true);
  });
  it('the write returns before the re-score runs, and the ledger is current after it (P8-56)', async () => {
    for (const d of REGULAR) await start(d);
    const queued: Array<() => void> = [];
    const lazy = new EventStore(db, { ...clock(), nowMs: () => 1_800_000_000_000 + queued.length * 1000 + Math.floor(Math.random() * 1000) }, (fn) => { queued.push(fn); });
    await db.run("UPDATE prediction_score SET engine_version = '0.0.1', abs_error = 99");
    await lazy.append({ kind: 'flow', payload: { day: '2026-11-18', level: 'medium', flow_kind: 'period' } });
    // the entry is written and its own cycle is scored, but the old rows wait: nothing re-scored inside the write
    expect((await scores()).filter((r) => r.engine_version === '0.0.1')).toHaveLength(5);
    expect(queued).toHaveLength(1);
    await lazy.append({ kind: 'flow', payload: { day: '2026-11-19', level: 'light', flow_kind: 'period' } });
    expect(queued).toHaveLength(1); // one pass waits at a time
    queued[0]?.();
    await lazy.ledgerSettled();
    const after = await scores();
    expect(after.filter((r) => r.engine_version === '0.0.1')).toHaveLength(0);
    expect(after.every((r) => (r.abs_error as number) < 99)).toBe(true);
  });
  it('a write with nothing stale schedules no pass', async () => {
    const queued: Array<() => void> = [];
    const lazy = new EventStore(db, clock(), (fn) => { queued.push(fn); });
    for (const d of REGULAR) await lazy.append({ kind: 'flow', payload: { day: d, level: 'medium', flow_kind: 'period' } });
    expect(queued).toHaveLength(0);
  });
  it('measures one flow write on a 78-cycle history (P8-56; Node, not a phone)', async () => {
    let d = '2019-01-01';
    const events = [];
    for (let i = 0; i < 78; i++) { events.push({ kind: 'flow' as const, payload: { day: d, level: 'medium' as const, flow_kind: 'period' as const } }); const n = new Date(`${d}T00:00:00Z`); n.setUTCDate(n.getUTCDate() + 27 + (i % 4)); d = n.toISOString().slice(0, 10); }
    await store.appendMany(events);
    await store.ledgerSettled();
    const t0 = performance.now();
    await store.append({ kind: 'flow', payload: { day: d, level: 'light', flow_kind: 'period' } });
    const ms = performance.now() - t0;
    console.log(`[P8-56] one flow write on 78 cycles: ${ms.toFixed(0)} ms`);
    expect(ms).toBeLessThan(5000);
  });
  it('re-scores a cycle whose end moved and drops rows for cycles that no longer exist', async () => {
    const events = [];
    for (const d of REGULAR) events.push(await start(d));
    await store.retract(events[1]?.id as string); // the 2026-06-29 start is removed
    await start('2026-06-27'); // and entered two days earlier
    const rows = await scores();
    expect(rows.map((r) => r.cycle_id)).not.toContain('cyc-2026-06-29');
    expect(rows.map((r) => r.cycle_id)).toContain('cyc-2026-06-27');
    expect(rows.find((r) => r.cycle_id === 'cyc-2026-06-01')).toMatchObject({ actual_day: '2026-06-27', abs_error: 3 });
  });
  it('a cycle that turns suspect after a correction leaves the ledger', async () => {
    const events = [];
    for (const d of REGULAR) events.push(await start(d));
    await store.retract(events[1]?.id as string); // cycle 1 becomes 57 days: suspect_skip
    expect((await scores()).map((r) => r.cycle_id)).not.toContain('cyc-2026-06-01');
  });
  it('summary: counts, hit rates and average miss', async () => {
    for (const d of REGULAR) await start(d);
    const s = await ledgerSummary(db);
    expect(s.total).toBe(5);
    expect(s.in80).toBeGreaterThanOrEqual(3);
    expect(s.in80).toBeLessThanOrEqual(5);
    expect(s.meanAbsError).toBeGreaterThanOrEqual(0);
    expect(s.meanAbsError).toBeLessThan(3);
  });
  it('rows: one per scored cycle, newest first, with the range, the actual day and the hit', async () => {
    for (const d of REGULAR) await start(d);
    const rows = await ledgerRows(db);
    expect(rows).toHaveLength(5);
    expect(rows.map((r) => r.actual)).toEqual([...rows.map((r) => r.actual)].sort().reverse());
    for (const r of rows) {
      expect(r.lo80 <= r.hi80).toBe(true);
      expect(r.in80).toBe(r.lo80 <= r.actual && r.actual <= r.hi80);
      expect(r.absError).toBeGreaterThanOrEqual(0);
    }
  });
  it('summary of an empty ledger', async () => expect(await ledgerSummary(db)).toEqual({ total: 0, in80: 0, in95: 0, meanAbsError: 0 }));
  it('a forecast never uses information from after the day it was issued', async () => {
    // an LH surge logged in the later part of cycle 1 must not move the forecast issued on cycle 1 day 0
    for (const d of REGULAR.slice(0, 2)) await start(d);
    const before = (await scores())[0]?.predicted_day;
    await store.append({ kind: 'biomarker', payload: { day: '2026-06-20', type: 'lh', value: { result: 'positive' }, source: 'strip' } });
    expect((await scores())[0]?.predicted_day).toBe(before);
  });
});
