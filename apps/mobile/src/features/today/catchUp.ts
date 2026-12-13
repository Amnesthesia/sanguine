// Catch-up on a period she did not finish logging (P8-46 c). Pure: when to offer it, which days, and how the sheet's rows behave. Nothing is
// written here or without her tap on Save; the days are a suggestion shaped by her own history, never data (CLAUDE.md: the log holds facts).
import { addDays, type CycleRecord, type DailyLog, diffDays, type ISODate } from '@sanguine/engine';
import { USUAL_PERIODS } from '@/features/logging/usualFlow';

/** Past this many days from the period's start the question is not asked on its own any more: it is a forgotten week, not a forgotten day. */
export const CATCH_UP_WINDOW_DAYS = 14;
/** Days that must have passed since the last logged day. */
export const CATCH_UP_MIN_GAP = 2;
/** Her shortest period when she has none to compare: one logged day is then all that counts as unfinished. */
export const CATCH_UP_NO_HISTORY_SHORTEST = 2;
/** The length offered when she has fewer than two earlier periods (the engine's own default, D-111). */
export const CATCH_UP_DEFAULT_DAYS = 5;

export interface CatchUpPlan {
  cycleId: string;
  /** The period's start and its last logged day. */
  start: ISODate;
  lastLogged: ISODate;
  /** The proposed days, oldest first: unlogged days after the last logged one. */
  days: ISODate[];
  from: ISODate;
  to: ISODate;
  /** Her usual length in days: the middle of her last six periods, else the default. */
  usualDays: number;
  /** Two or more earlier periods set `usualDays`; otherwise it is only the default and the copy does not say "usually". */
  hasHistory: boolean;
}
interface Inputs { records: CycleRecord[]; logs: DailyLog[]; today: ISODate }

/** Earlier periods with a confirmed length, oldest first, at most six: an unconfirmed one-day period is not one (D-167). */
const lengthsOf = (records: CycleRecord[]): number[] =>
  records.slice(0, -1).filter((c) => c.quality === 'valid' && c.bleedDays !== undefined).slice(-USUAL_PERIODS).map((c) => c.bleedDays as number);
const median = (xs: number[]): number => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? (s[m] as number) : ((s[m - 1] as number) + (s[m] as number)) / 2; };

function open(i: Inputs): { rec: CycleRecord; last: ISODate; lengths: number[] } | undefined {
  const rec = i.records.at(-1);
  if (!rec || i.today < rec.start) return undefined;
  const last = rec.end ?? rec.start;
  // bleeding that is not a period (a withdrawal bleed, post-pregnancy) is never asked about
  const kind = i.logs.find((l) => l.date === last)?.flowKind;
  if (kind !== undefined && kind !== 'period') return undefined;
  return { rec, last, lengths: lengthsOf(i.records) };
}
/** Unlogged days (no flow of any kind) from the day after `last` to `to`, capped at today. */
function unlogged(logs: DailyLog[], last: ISODate, to: ISODate, today: ISODate): ISODate[] {
  const hasFlow = new Set(logs.filter((l) => l.flow !== undefined).map((l) => l.date));
  const out: ISODate[] = [];
  for (let d = addDays(last, 1); d <= to && d <= today; d = addDays(d, 1)) if (!hasFlow.has(d)) out.push(d);
  return out;
}
const usualOf = (lengths: number[]): number => (lengths.length >= 2 ? Math.max(1, Math.round(median(lengths))) : CATCH_UP_DEFAULT_DAYS);
const plan = (o: NonNullable<ReturnType<typeof open>>, days: ISODate[]): CatchUpPlan | undefined => {
  const from = days[0];
  const to = days.at(-1);
  if (!from || !to) return undefined;
  return { cycleId: o.rec.id, start: o.rec.start, lastLogged: o.last, days, from, to, hasHistory: o.lengths.length >= 2, usualDays: usualOf(o.lengths) };
};

/** The question Today asks, or undefined: the latest period has fewer logged days than her shortest of the last six (two with no history), at least two days
 *  have passed since its last logged day, she logged no end for it, has not answered for it (`answered`: cycle ids) and it started within two weeks. */
export function catchUpQuestion(i: Inputs & { answered: readonly string[]; /** Estimates are paused by a life state: nothing is asked. */ paused?: boolean }): CatchUpPlan | undefined {
  const o = open(i);
  if (!o || i.paused || i.answered.includes(o.rec.id)) return undefined;
  if (diffDays(i.today, o.rec.start) >= CATCH_UP_WINDOW_DAYS || diffDays(i.today, o.last) < CATCH_UP_MIN_GAP) return undefined;
  const loggedDays = diffDays(o.last, o.rec.start) + 1;
  const shortest = o.lengths.length ? Math.min(...o.lengths) : CATCH_UP_NO_HISTORY_SHORTEST;
  if (loggedDays >= shortest) return undefined;
  if (i.logs.some((l) => l.date > o.last && l.flow === 'none' && l.date <= i.today)) return undefined; // she logged that it stopped
  return plan(o, unlogged(i.logs, o.last, addDays(o.rec.start, usualOf(o.lengths) - 1), i.today));
}

/** "Fill in to here" (a half-filled calendar day, or "and yesterday?" on Today): the unlogged days after the last logged one up to `upTo`, whatever the trigger says. */
export function catchUpDays(i: Inputs & { upTo: ISODate }): CatchUpPlan | undefined {
  const o = open(i);
  return o ? plan(o, unlogged(i.logs, o.last, i.upTo, i.today)) : undefined;
}

/** How many of the proposed days are chosen after switching day `index` (0-based) on or off. The chosen days are always one run from the last logged day, so
 *  a gap in the middle can never read as a second period. */
export const toggleCatchUpDay = (chosen: number, index: number, on: boolean): number => (on ? Math.max(chosen, index + 1) : Math.min(chosen, index));
