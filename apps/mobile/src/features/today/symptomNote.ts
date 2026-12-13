// Symptom patterns from the user's own logs (P8-11, D-087, amended by D-164). Today's note says which of her symptoms she logged around this
// point in her past cycles; `upcomingSymptomRuns` finds the coming days where that is true, for the "coming up" line and the symptom
// reminder. Reads closed valid cycles and daily logs only; never feeds the engine (C-10, ER-03): no date, range or grade moves.
import { addDays, type CycleRecord, type DailyLog, diffDays, type ISODate, type Prediction } from '@sanguine/engine';
import type { TodayModel } from './todayModel';

/** Codes a pattern may name (D-087, widened in D-164 to mood codes and PMS, which Clue imports carry most): no libido or sex, bowel,
 *  bleeding, mid-cycle or vasomotor codes (P8-4 covers vasomotor), and no positive moods (a pattern of "happy" is not a heads-up). */
export const NOTE_SYMPTOMS: ReadonlySet<string> = new Set([
  'cramps', 'headache', 'bloating', 'breast_tenderness', 'acne', 'fatigue', 'back_pain', 'joint_pain', 'pelvic_pain',
  'nausea', 'dizziness', 'insomnia', 'food_cravings', 'appetite_increase', 'oily_skin', 'puffiness', 'smell_sensitivity',
  'pms', 'mood_low', 'mood_swings', 'irritability', 'anxiety', 'sensitive', 'stressed', 'unfocused',
]);
const LOOKBACK = 6; // tracked closed cycles looked at
const SEARCH = 12; // the last closed valid cycles searched for tracked ones
const MIN_CYCLES = 3;
const MIN_HITS = 3;
const MIN_SHARE = 0.5;
const WINDOW = 1; // ±1 day
const MAX_LINES = 2;
/** Days before the most likely next start that are matched by days before the period rather than by cycle day (D-164): premenstrual
 *  symptoms follow the next period, so counting from the start lets them drift in cycles of different lengths. */
export const PRE_PERIOD_DAYS = 7;

/** Which past days a day is compared with: the same cycle day, or the same number of days before the next period. */
export type Align = { day: number } | { before: number };
export interface NoteLine { code: string; hits: number; cycles: number }
export interface SymptomRun { lo: ISODate; hi: ISODate; codes: string[] }

/** How `date` in the cycle that started on `start` lines up with past cycles, given the next period's most likely start. */
export function alignOn(date: ISODate, start: ISODate, nextPoint: ISODate | undefined): Align {
  const before = nextPoint ? diffDays(nextPoint, date) : Number.POSITIVE_INFINITY;
  if (before <= PRE_PERIOD_DAYS) return { before: Math.max(1, before) };
  return { day: diffDays(date, start) + 1 };
}

/** The pattern reader over her history: call it with an alignment, get at most two lines. Built once, read for many days. */
export function symptomPattern(cycles: CycleRecord[], logs: DailyLog[]): (at: Align | undefined) => NoteLine[] {
  const byDay = new Map<ISODate, string[]>();
  for (const l of logs) {
    const codes = (l.symptoms ?? []).map((s) => s.code).filter((c) => NOTE_SYMPTOMS.has(c));
    if (codes.length) byDay.set(l.date, [...(byDay.get(l.date) ?? []), ...codes]);
  }
  // a cycle with no symptom logged at all is a tracking gap, not an absence of symptoms: it is not looked at (D-164)
  const past = cycles
    .filter((c) => c.quality === 'valid' && c.length !== undefined && c.nextStart !== undefined)
    .sort((a, b) => a.start.localeCompare(b.start))
    .slice(-SEARCH)
    .filter((c) => { for (let d = 0; d < (c.length as number); d++) if (byDay.has(addDays(c.start, d))) return true; return false; })
    .slice(-LOOKBACK);
  return (at) => {
    if (at === undefined || past.length < MIN_CYCLES) return [];
    const hits = new Map<string, number>();
    for (const c of past) {
      const len = c.length as number;
      const seen = new Set<string>();
      if ('day' in at) {
        for (let d = Math.max(1, at.day - WINDOW); d <= Math.min(len, at.day + WINDOW); d++)
          for (const code of byDay.get(addDays(c.start, d - 1)) ?? []) seen.add(code);
      } else {
        for (let k = Math.max(1, at.before - WINDOW); k <= Math.min(len, at.before + WINDOW); k++)
          for (const code of byDay.get(addDays(c.nextStart as ISODate, -k)) ?? []) seen.add(code);
      }
      for (const code of seen) hits.set(code, (hits.get(code) ?? 0) + 1);
    }
    return [...hits]
      .filter(([, h]) => h >= MIN_HITS && h / past.length >= MIN_SHARE)
      .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
      .slice(0, MAX_LINES)
      .map(([code, h]) => ({ code, hits: h, cycles: past.length }));
  };
}

/** Today's note. `at` is a cycle day (the old form) or an alignment. */
export function symptomNote(cycles: CycleRecord[], logs: DailyLog[], at: Align | number | undefined): NoteLine[] {
  return symptomPattern(cycles, logs)(typeof at === 'number' ? { day: at } : at);
}

/** The note shows only on an ordinary Today: not empty, suspended (pregnant, hormonal) or late, and only if the user leaves it on. */
export const noteDay = (on: boolean, state: TodayModel['state'], dayOfCycle: number | undefined): number | undefined =>
  on && (state === 'predicted' || state === 'inProgress') ? dayOfCycle : undefined;

/** Today's alignment: by cycle day, or by days before the period once that is a week or less away (D-164). */
export function noteAlign(on: boolean, state: TodayModel['state'], today: ISODate, dayOfCycle: number | undefined, p: Prediction | undefined): Align | undefined {
  const day = noteDay(on, state, dayOfCycle);
  if (day === undefined) return undefined;
  const start = addDays(today, -(day - 1));
  return state === 'inProgress' ? { day } : alignOn(today, start, p?.nextPeriod?.point);
}

/** Runs of consecutive days in the current cycle, from its start to the day before the most likely next start, on which her own pattern names
 *  at least one symptom; each run carries the codes of its first day. Past days are included so a run that began yesterday keeps its start
 *  (a reminder then is not sent again every morning). Nothing while estimates are paused or before a period is logged. */
export function upcomingSymptomRuns(cycles: CycleRecord[], logs: DailyLog[], p: Prediction | undefined, today: ISODate): SymptomRun[] {
  const next = p?.nextPeriod;
  if (!p || p.suspended || !next || today > next.i80.hi) return [];
  let start: ISODate | undefined;
  for (const c of cycles) if (c.start <= today && (!start || c.start > start)) start = c.start;
  if (!start) return [];
  const read = symptomPattern(cycles, logs);
  const runs: SymptomRun[] = [];
  let open: SymptomRun | undefined;
  for (let date = start; date < next.point; date = addDays(date, 1)) {
    const codes = read(alignOn(date, start, next.point)).map((l) => l.code);
    if (!codes.length) { open = undefined; continue; }
    if (open) open.hi = date;
    else { open = { lo: date, hi: date, codes }; runs.push(open); }
  }
  return runs;
}
