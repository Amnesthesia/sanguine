// On-device calibration ledger (PLAN.md §4.15): one record per closed cycle, never leaves the phone.
// The record keeps what the engine forecast on the day the cycle started, so it is scored without hindsight.
import { diffDays, lifeStateStart, predict, type History } from '@sanguine/engine';
import type { Database } from './database';
import type { CycleRow, Projection } from './project';

const SCORED_BASIS = 'calendar';
/** D-162: rows an older engine scored are re-scored at most this many per pass, newest first. The pass runs after the write of the user's next
 *  entry has committed (P8-56), and each re-score is one `predict` (about 5 ms on Node with 80 cycles), so a long history catches up over a few
 *  passes without a long single transaction. */
export const RESCORE_PER_PASS = 8;

function historyAsOf(h: History, asOf: string): History {
  const upTo = <T extends { date: string }>(xs: T[]) => xs.filter((x) => x.date <= asOf);
  return {
    ...h,
    cycles: h.cycles.filter((c) => c.start <= asOf).map((c) => ({ ...c, ...(c.end && c.end > asOf ? { end: asOf } : {}) })),
    temperatures: upTo(h.temperatures), lh: upTo(h.lh), mucus: upTo(h.mucus), cervix: upTo(h.cervix), logs: upTo(h.logs),
    excluded: (h.excluded ?? []).filter((d) => d <= asOf), confirmedLong: (h.confirmedLong ?? []).filter((d) => d <= asOf),
  };
}

function forecastFor(p: Projection, c: CycleRow) {
  const asOf = c.start_day;
  const settings = { ...p.settings, lifeStates: p.settings.lifeStates.filter((s) => lifeStateStart(s) <= asOf) };
  return predict(historyAsOf(p.history, asOf), settings, asOf).nextPeriod;
}

const upsert = (tx: Database, c: CycleRow, f: NonNullable<ReturnType<typeof forecastFor>>, actual: string, engineVersion: string) =>
  tx.run(
    `INSERT OR REPLACE INTO prediction_score (cycle_id, engine_version, predicted_day, lo80, hi80, actual_day, basis, confidence, abs_error, in80, in95)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    [c.id, engineVersion, f.point, f.i80.lo, f.i80.hi, actual, SCORED_BASIS, f.confidence, Math.abs(diffDays(actual, f.point)),
      f.i80.lo <= actual && actual <= f.i80.hi ? 1 : 0, f.i95.lo <= actual && actual <= f.i95.hi ? 1 : 0],
  );

const closedCycles = (p: Projection) => p.cycles.filter((c) => c.quality === 'valid' && c.next_start !== null);
const existingScores = async (tx: Database) => new Map((await tx.all<{ cycle_id: string; actual_day: string; engine_version: string }>('SELECT cycle_id, actual_day, engine_version FROM prediction_score')).map((r) => [r.cycle_id, r]));

/** The quick part, inside the write transaction: inserts missing records (normally one), re-scores a cycle whose actual end changed, and removes
 *  records of cycles that no longer qualify. Returns how many rows an older engine scored are still waiting for `rescoreLedger` (P8-56: the
 *  catch-up no longer holds up the entry that triggered it). */
export async function updateLedger(tx: Database, p: Projection, engineVersion: string): Promise<number> {
  const closed = closedCycles(p);
  const existing = await existingScores(tx);
  const keep = new Set(closed.map((c) => c.id));
  for (const id of existing.keys()) if (!keep.has(id)) await tx.run('DELETE FROM prediction_score WHERE cycle_id = ?', [id]);
  let stale = 0;
  for (const c of [...closed].reverse()) {
    const actual = c.next_start as string;
    const row = existing.get(c.id);
    if (row?.actual_day === actual) { if (row.engine_version !== engineVersion) stale++; continue; }
    const f = forecastFor(p, c);
    if (f) await upsert(tx, c, f, actual, engineVersion);
  }
  return stale;
}

/** The slow part, after the write has committed and in its own transaction (P8-56, D-162 (4)): re-scores rows an older engine scored (the count
 *  describes the engine running now, each forecast still made from what was known when its cycle started), at most RESCORE_PER_PASS per pass,
 *  newest first. Returns how many are still stale. The ledger is derived data, so it may lag a write by a moment. */
export async function rescoreLedger(tx: Database, p: Projection, engineVersion: string): Promise<number> {
  const existing = await existingScores(tx);
  let budget = RESCORE_PER_PASS;
  let left = 0;
  for (const c of [...closedCycles(p)].reverse()) {
    const row = existing.get(c.id);
    if (!row || row.engine_version === engineVersion || row.actual_day !== c.next_start) continue;
    if (budget <= 0) { left++; continue; }
    const f = forecastFor(p, c);
    if (!f) continue;
    budget--;
    await upsert(tx, c, f, c.next_start as string, engineVersion);
  }
  return left;
}

export interface LedgerSummary { total: number; in80: number; in95: number; meanAbsError: number }
export interface LedgerRow { cycleId: string; lo80: string; hi80: string; actual: string; absError: number; in80: boolean }

/** Every scored cycle, newest first, for the per-cycle list on the Accuracy tab. */
export async function ledgerRows(db: Database): Promise<LedgerRow[]> {
  const rows = await db.all<{ cycle_id: string; lo80: string; hi80: string; actual_day: string; abs_error: number; in80: number }>('SELECT cycle_id, lo80, hi80, actual_day, abs_error, in80 FROM prediction_score ORDER BY actual_day DESC');
  return rows.map((r) => ({ cycleId: r.cycle_id, lo80: r.lo80, hi80: r.hi80, actual: r.actual_day, absError: r.abs_error, in80: r.in80 === 1 }));
}

export async function ledgerSummary(db: Database): Promise<LedgerSummary> {
  const r = await db.get<{ n: number; a: number | null; b: number | null; e: number | null }>('SELECT COUNT(*) n, SUM(in80) a, SUM(in95) b, AVG(abs_error) e FROM prediction_score');
  return { total: r?.n ?? 0, in80: r?.a ?? 0, in95: r?.b ?? 0, meanAbsError: r?.e ?? 0 };
}
