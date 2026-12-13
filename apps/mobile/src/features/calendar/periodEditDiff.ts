// "Edit period" (P8-52): what changes between the period days she had and the days she painted. Pure; the writes are in periodEditApply.ts.
import { addDays, diffDays, type ISODate, MIN_VALID_LENGTH } from '@sanguine/engine';
import { PERIOD_JOIN_DAYS } from '@/data/project';

/** Days up to one missing day apart are one run, as the projection joins them without asking (D-052). */
const RUN_GAP_DAYS = 2;

export interface PeriodEditDiff {
  /** Days newly painted, oldest first; `periodDay` is the day's place in its painted run (1 = first), which picks her usual flow for it. */
  add: Array<{ day: ISODate; periodDay: number }>;
  /** Period days she unpainted, oldest first: each is written as no flow and its period start/end marker retracted (D-113). */
  remove: ISODate[];
  /** Pairs of painted runs 3 to 7 days apart that this edit brought about: the "same period?" question, asked once at Done (§5.4, D-094). */
  asks: Array<{ earlier: ISODate; later: ISODate; askedOn: ISODate }>;
}

interface Run { start: ISODate; end: ISODate; days: ISODate[] }
function runsOf(days: Iterable<ISODate>): Run[] {
  const runs: Run[] = [];
  for (const d of [...days].sort()) {
    const last = runs.at(-1);
    if (last && diffDays(d, last.end) <= RUN_GAP_DAYS) { last.end = d; last.days.push(d); } else runs.push({ start: d, end: d, days: [d] });
  }
  return runs;
}

/** `before`: the period days now; `painted`: the days after her edit. Future days (after `today`) cannot be edited and are ignored on both sides. */
export function periodEditDiff(before: ReadonlySet<ISODate>, painted: ReadonlySet<ISODate>, today: ISODate): PeriodEditDiff {
  const past = (s: ReadonlySet<ISODate>) => new Set([...s].filter((d) => d <= today));
  const b = past(before);
  const p = past(painted);
  const runs = runsOf(p);
  const added = new Set([...p].filter((d) => !b.has(d)));
  const add = [...added].sort().map((day) => ({ day, periodDay: diffDays(day, (runs.find((r) => r.days.includes(day)) as Run).start) + 1 }));
  const remove = [...b].filter((d) => !p.has(d)).sort();
  const asks: PeriodEditDiff['asks'] = [];
  for (let i = 1; i < runs.length; i++) {
    const a = runs[i - 1] as Run;
    const c = runs[i] as Run;
    const gap = diffDays(c.start, a.end);
    if (gap <= RUN_GAP_DAYS || gap > PERIOD_JOIN_DAYS || diffDays(c.start, a.start) >= MIN_VALID_LENGTH) continue;
    if (b.has(a.end) && b.has(c.start)) continue; // the gap was already there
    const askedOn = [...a.days, ...c.days].find((d) => added.has(d));
    if (askedOn) asks.push({ earlier: a.start, later: c.start, askedOn });
  }
  return { add, remove, asks };
}

/** The days of a drag from `from` to `to`, both ends included, whichever way it runs. */
export function daysBetween(from: ISODate, to: ISODate): ISODate[] {
  const [a, b] = from <= to ? [from, to] : [to, from];
  const out: ISODate[] = [];
  for (let d = a; d <= b; d = addDays(d, 1)) out.push(d);
  return out;
}
