// Stacked cycle history (P8-58): every cycle as one row, lined up by cycle day, from her own logs. A picture of what she logged; it states no
// pattern and never feeds the engine (symptoms never change an estimate). Pure: one pass over the logs, then one over each cycle's days.
import { addDays, type CycleRecord, type DailyLog, diffDays, type ISODate } from '@sanguine/engine';

export const MAX_STACK_DAYS = 60; // the axis stops here; a longer cycle shows "+N" (owner plan, T3-1)
export const MAX_STACK_SYMPTOMS = 3;
const MAX_OPTIONS = 12;
/** `endUnknown` (D-167): a one-day period whose end she never confirmed; draw the logged day only, not a guessed run to `end`. */
export type StackCycle = CycleRecord; // `endUnknown` (D-167) is on the record
export type Alignment = 'start' | 'next';

export interface StackOpts { align: Alignment; symptoms: readonly string[]; today: ISODate; energy?: ReadonlyArray<{ day: ISODate; level: number }> }
export interface StackRow {
  id: string;
  startISO: ISODate;
  /** The cycle's length; undefined for the open cycle. */
  length: number | undefined;
  current: boolean;
  quality: CycleRecord['quality'];
  /** Left out of estimates (anything but typical, and not the open cycle): drawn faded, with its quality word. */
  setAside: boolean;
  /** Days drawn, at most MAX_STACK_DAYS; `hiddenDays` more lie past the cap, on `hiddenSide`. */
  shownDays: number;
  hiddenDays: number;
  hiddenSide: 'start' | 'end';
  /** Column of the first drawn day (0 by start; right-aligned by next period). */
  startCol: number;
  /** Columns with a logged period day / spotting. */
  period: number[];
  spotting: number[];
  bleedDays: number;
  symptoms: Array<{ code: string; slot: number; cols: number[] }>;
  /** Every day-of-cycle (1-based) a chosen symptom was logged, cap or not, for the spoken summary. */
  symptomDays: Record<string, number[]>;
  energy: Array<{ col: number; level: number }>;
}
export interface StackModel { rows: StackRow[]; axisDays: number; hasEnergy: boolean }

const BLEED = new Set(['light', 'medium', 'heavy']);

export function stackModel(cycles: readonly StackCycle[], logs: readonly DailyLog[], opts: StackOpts): StackModel {
  const byDate = new Map<ISODate, DailyLog>();
  for (const l of logs) byDate.set(l.date, l);
  const energy = new Map<ISODate, number>();
  for (const e of opts.energy ?? []) energy.set(e.day, e.level);
  const chosen = opts.symptoms.slice(0, MAX_STACK_SYMPTOMS);

  const sorted = [...cycles].sort((a, b) => (a.start < b.start ? 1 : -1))
    // by next period the open cycle has no right edge to line up on
    .filter((c) => opts.align === 'start' || c.nextStart !== undefined);
  const spans = sorted.map((c) => {
    const total = c.length ?? Math.max(1, diffDays(opts.today, c.start) + 1);
    const shown = Math.min(total, MAX_STACK_DAYS);
    return { c, total, shown, hidden: total - shown };
  });
  const axisDays = spans.reduce((m, s) => Math.max(m, s.shown), 0);
  let hasEnergy = false;

  const rows = spans.map(({ c, total, shown, hidden }): StackRow => {
    // by start the window is days 1..shown; by next period it is the last `shown` days of the cycle
    const lo = opts.align === 'start' ? 0 : hidden;
    const startCol = opts.align === 'start' ? 0 : axisDays - shown;
    const colOf = (offset: number) => (offset >= lo && offset < lo + shown ? startCol + offset - lo : undefined);
    const period: number[] = [];
    const spotting: number[] = [];
    const marks = chosen.map((code, slot) => ({ code, slot, cols: [] as number[] }));
    const symptomDays: Record<string, number[]> = {};
    const en: StackRow['energy'] = [];
    let bleedDays = 0;
    const known = c.end && !c.endUnknown ? diffDays(c.end, c.start) : -1;
    for (let o = 0; o < total; o++) {
      const day = addDays(c.start, o);
      const log = byDate.get(day);
      const bleeding = (o <= known) || (log?.flow !== undefined && BLEED.has(log.flow) && (log.flowKind === undefined || log.flowKind === 'period'));
      const col = colOf(o);
      if (bleeding) { bleedDays++; if (col !== undefined) period.push(col); }
      else if (log?.flow === 'spotting' && col !== undefined) spotting.push(col);
      if (log?.symptoms) for (const m of marks) if (log.symptoms.some((s) => s.code === m.code)) {
        symptomDays[m.code] = [...(symptomDays[m.code] ?? []), o + 1];
        if (col !== undefined) m.cols.push(col);
      }
      const lv = energy.get(day);
      if (lv !== undefined) { hasEnergy = true; if (col !== undefined) en.push({ col, level: lv }); }
    }
    return {
      id: c.id, startISO: c.start, length: c.length, current: c.nextStart === undefined, quality: c.quality,
      setAside: c.nextStart !== undefined && c.quality !== 'valid',
      shownDays: shown, hiddenDays: hidden, hiddenSide: opts.align === 'start' ? 'end' : 'start', startCol,
      period, spotting, bleedDays, symptoms: marks, symptomDays, energy: en,
    };
  });
  return { rows, axisDays, hasEnergy };
}

function counts(logs: readonly DailyLog[]): Array<[string, number]> {
  const n = new Map<string, number>();
  for (const l of logs) for (const s of l.symptoms ?? []) n.set(s.code, (n.get(s.code) ?? 0) + 1);
  return [...n].sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1));
}
/** Her three most-logged symptoms: the chips' default. */
export const topSymptoms = (logs: readonly DailyLog[]): string[] => counts(logs).slice(0, MAX_STACK_SYMPTOMS).map(([c]) => c);
/** The chips: every symptom she has logged, most logged first. */
export const stackSymptomOptions = (logs: readonly DailyLog[]): string[] => counts(logs).slice(0, MAX_OPTIONS).map(([c]) => c);
