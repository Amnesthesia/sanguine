// "Usual" flow for a day of the period (P8-46, P8-48): a caption on the check-in buttons, never a pre-selected answer and never written for her.
import { addDays, analyzeCycles, type EngineSettings, type History, type ISODate } from '@sanguine/engine';
import type { FlowLevel } from '@/data/events';

/** The last six valid periods, as the engine's period-end estimate uses (D-111). */
export const USUAL_PERIODS = 6;
/** Fewer periods than this with a flow logged on the day give no hint: one period is not "usual". */
export const USUAL_MIN_PERIODS = 2;

/** The most common flow on `periodDay` (1 = the first day) across the last six valid periods that logged one. A tie goes to the more recent period.
 *  `settings` classifies the periods (a set-aside one is left out); without it every period in `history` counts. `excludeStart`: the period in progress. */
export function usualFlow(periodDay: number, history: History, o: { settings?: EngineSettings; excludeStart?: ISODate } = {}): Exclude<FlowLevel, 'none'> | undefined {
  const cycles = o.settings ? analyzeCycles(history, o.settings).map((c) => c.record) : history.cycles;
  const periods = cycles.filter((c) => c.quality === 'valid' && c.start !== o.excludeStart).slice(-USUAL_PERIODS);
  const flowOn = new Map<ISODate, NonNullable<History['logs'][number]['flow']>>();
  for (const l of history.logs) if (l.flow && (l.flowKind ?? 'period') === 'period') flowOn.set(l.date, l.flow);
  const seen = new Map<Exclude<FlowLevel, 'none'>, { n: number; last: number }>();
  periods.forEach((c, i) => {
    const day = addDays(c.start, periodDay - 1);
    if (c.end && day > c.end) return;
    const f = flowOn.get(day);
    if (!f || f === 'none') return;
    seen.set(f, { n: (seen.get(f)?.n ?? 0) + 1, last: i });
  });
  const total = [...seen.values()].reduce((s, v) => s + v.n, 0);
  if (total < USUAL_MIN_PERIODS) return undefined;
  return [...seen.entries()].sort(([, a], [, b]) => b.n - a.n || b.last - a.last)[0]?.[0];
}
