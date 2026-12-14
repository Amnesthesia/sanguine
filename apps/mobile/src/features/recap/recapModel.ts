// End-of-cycle recap (P8-49): how a closed cycle went, from her own logs and the accuracy record, with no new estimate. Pure: no I/O, never feeds
// the engine (symptoms never change a prediction). There is no ovulation or fertile content here at all, so teen mode has nothing to hide.
import { addDays, type CycleRecord, type DailyLog, diffDays, type ISODate } from '@sanguine/engine';
import { NOTE_SYMPTOMS } from '@/features/today/symptomNote';

/** The Today card shows for this many days after the new period started, then only the cycle's own screen keeps it. */
export const RECAP_WINDOW_DAYS = 10;
const USUAL_CYCLES = 6; // her last six typical closed cycles, as the engine's analysed records
const MIN_USUAL = 3;
export const MAX_RECAP_SYMPTOMS = 3;
const MIN_ENERGY_DAYS = 2;

export interface LedgerFact { lo80: ISODate; hi80: ISODate; actual: ISODate }
export type LengthFact = { kind: 'within' | 'longer' | 'shorter'; n: number; lo: number; hi: number } | { kind: 'plain'; n: number };
export type AccuracyFact = { kind: 'inside'; lo: ISODate; hi: ISODate } | { kind: 'after' | 'before'; days: number; lo: ISODate; hi: ISODate };
export type BleedFact = { kind: 'days'; n: number } | { kind: 'unknown' };
export interface SymptomFact { code: string; n: number; from: number; to: number }
export interface RangeChange { kind: 'down' | 'up' | 'same'; now: number; before: number }
export interface RecapModel {
  cycleId: string;
  start: ISODate;
  /** Last day of the cycle. */
  end: ISODate;
  length: LengthFact;
  /** The quality of a cycle left out of estimates: it is named, and no accuracy claim is made. */
  setAside?: CycleRecord['quality'];
  accuracy?: AccuracyFact;
  bleed?: BleedFact;
  symptoms: SymptomFact[];
  /** Logged energy as 1-based cycle days; empty below two days. */
  energy: Array<{ day: number; level: number }>;
  rangeChange?: RangeChange;
}
export interface RecapInput {
  cycle: CycleRecord;
  records: readonly CycleRecord[];
  logs: readonly DailyLog[];
  energy: ReadonlyArray<{ day: ISODate; level: number }>;
  /** What the engine showed on the day this cycle started, from the accuracy ledger; absent until the row is written or re-scored (D-172). */
  ledger: LedgerFact | undefined;
  /** The current 80% range for the next period, given only for the latest closed cycle. */
  nextRange: { lo: ISODate; hi: ISODate } | undefined;
}

const width = (lo: ISODate, hi: ISODate) => diffDays(hi, lo) + 1; // both ends counted, as the ovulation range (D-162)

/** Shortest to longest of her last six typical closed cycles before `cycle`; none under three. */
export function usualRange(records: readonly CycleRecord[], cycle: CycleRecord): { lo: number; hi: number } | undefined {
  const lens = records
    .filter((c) => c.quality === 'valid' && c.length !== undefined && c.nextStart !== undefined && c.start < cycle.start)
    .sort((a, b) => a.start.localeCompare(b.start)).slice(-USUAL_CYCLES).map((c) => c.length as number);
  return lens.length < MIN_USUAL ? undefined : { lo: Math.min(...lens), hi: Math.max(...lens) };
}

/** The shortest run of days holding at least 70% of the logged days (earliest on a tie): "mostly on days 2 to 4". */
export function cluster(days: readonly number[]): { from: number; to: number } {
  const s = [...days].sort((a, b) => a - b);
  const need = Math.ceil((s.length * 7) / 10);
  let best = { from: s[0] as number, to: s[s.length - 1] as number };
  for (let i = 0; i + need <= s.length; i++) {
    const from = s[i] as number;
    const to = s[i + need - 1] as number;
    if (to - from < best.to - best.from) best = { from, to };
  }
  return best;
}

export function recapModel({ cycle, records, logs, energy, ledger, nextRange }: RecapInput): RecapModel {
  const len = cycle.length ?? 0;
  const end = addDays(cycle.start, Math.max(0, len - 1));
  const setAside = cycle.quality === 'valid' ? undefined : cycle.quality;
  const usual = setAside ? undefined : usualRange(records, cycle);
  const length: LengthFact = !usual ? { kind: 'plain', n: len } : { kind: len < usual.lo ? 'shorter' : len > usual.hi ? 'longer' : 'within', n: len, lo: usual.lo, hi: usual.hi };

  let accuracy: AccuracyFact | undefined;
  if (ledger && !setAside) {
    const { lo80: lo, hi80: hi, actual } = ledger;
    accuracy = actual > hi ? { kind: 'after', days: diffDays(actual, hi), lo, hi } : actual < lo ? { kind: 'before', days: diffDays(lo, actual), lo, hi } : { kind: 'inside', lo, hi };
  }

  const bleed: BleedFact | undefined = cycle.bleedDays ? { kind: 'days', n: cycle.bleedDays } : cycle.endUnknown ? { kind: 'unknown' } : undefined;

  const byCode = new Map<string, Set<number>>();
  for (const l of logs) {
    if (l.date < cycle.start || l.date > end) continue;
    const day = diffDays(l.date, cycle.start) + 1;
    for (const s of l.symptoms ?? []) if (NOTE_SYMPTOMS.has(s.code)) byCode.set(s.code, (byCode.get(s.code) ?? new Set()).add(day));
  }
  const symptoms = [...byCode].sort(([a, x], [b, y]) => y.size - x.size || (a < b ? -1 : 1)).slice(0, MAX_RECAP_SYMPTOMS)
    .map(([code, days]) => ({ code, n: days.size, ...cluster([...days]) }));

  const curve = energy.filter((e) => e.day >= cycle.start && e.day <= end).map((e) => ({ day: diffDays(e.day, cycle.start) + 1, level: e.level }));

  let rangeChange: RangeChange | undefined;
  if (ledger && nextRange && !setAside) {
    const before = width(ledger.lo80, ledger.hi80);
    const now = width(nextRange.lo, nextRange.hi);
    rangeChange = { kind: now < before ? 'down' : now > before ? 'up' : 'same', now, before };
  }

  return { cycleId: cycle.id, start: cycle.start, end, length, ...(setAside ? { setAside } : {}), ...(accuracy ? { accuracy } : {}), ...(bleed ? { bleed } : {}), symptoms, energy: curve.length >= MIN_ENERGY_DAYS ? curve : [], ...(rangeChange ? { rangeChange } : {}) };
}

/** The cycle Today recaps: the latest closed one, while its successor started within the window and she has not dismissed it. */
export function recapTarget(records: readonly CycleRecord[], today: ISODate, dismissed: readonly string[]): CycleRecord | undefined {
  const latest = records.filter((c) => c.nextStart !== undefined && c.length !== undefined).sort((a, b) => b.start.localeCompare(a.start))[0];
  if (!latest || dismissed.includes(latest.id)) return undefined;
  const since = diffDays(today, latest.nextStart as ISODate);
  return since >= 0 && since <= RECAP_WINDOW_DAYS ? latest : undefined;
}
