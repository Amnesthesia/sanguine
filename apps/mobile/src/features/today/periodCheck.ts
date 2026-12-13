// Today's two period check-ins (P8-46 b, P8-48). Pure: when each card shows. Each card only asks; a flow is written after her tap, never before.
import { addDays, type CycleRecord, type DailyLog, diffDays, type ISODate, type Prediction } from '@sanguine/engine';

interface Base {
  prediction: Prediction | undefined;
  /** The latest period: `History.cycles.at(-1)`, whose `end` is its last logged period day. */
  open: Pick<CycleRecord, 'start' | 'end'> | undefined;
  logs: DailyLog[];
  today: ISODate;
  /** Today's logged flow level, if any. */
  todayFlow: string | null | undefined;
}

export interface StillBleeding {
  /** The day of the period today is: "Day 3 of your period". */
  day: number;
  /** Yesterday is unlogged too, so the card also offers to fill it in ("and yesterday?"). */
  yesterdayOpen: boolean;
}

/** "Still bleeding?": the estimate (`currentBleed`, D-111) says the period may still be going, today lies after its last logged day and within the 80% range of its
 *  end, today has no flow of its own and the bleeding is a period. `currentBleed` is absent once she logged a no-flow day or as many days as the estimate. */
export function stillBleedingCard(i: Base): StillBleeding | undefined {
  const p = i.prediction;
  const cb = p && !p.suspended ? p.currentBleed : undefined;
  if (!cb || !i.open || i.todayFlow) return undefined;
  const last = i.open.end ?? i.open.start;
  if (i.today <= last || i.today > cb.i80.hi) return undefined;
  const kind = i.logs.find((l) => l.date === last)?.flowKind;
  if (kind !== undefined && kind !== 'period') return undefined;
  const yesterday = addDays(i.today, -1);
  return { day: diffDays(i.today, i.open.start) + 1, yesterdayOpen: yesterday > last && !i.logs.some((l) => l.date === yesterday && l.flow !== undefined) };
}

export interface PeriodStart {
  /** Where today sits against the next period's estimate. */
  where: 'inRange' | 'past' | 'late';
}

/** "Has your period started?": today is inside the next period's 80% range or later (past the most likely day, or late), no period start is logged since the range
 *  opened and estimates are not paused. `notYetOn`: the day she last answered "Not yet", which hides the card for that day. `forced`: opened from the reminder's
 *  action, which skips only that answer. Spotting is not a start, so it does not hide the card. */
export function periodStartCard(i: Base & { notYetOn?: ISODate | undefined; forced?: boolean }): PeriodStart | undefined {
  const p = i.prediction;
  const next = p && !p.suspended ? p.nextPeriod : undefined;
  if (!next || !i.open) return undefined;
  if (i.today < next.i80.lo || i.open.start >= next.i80.lo || i.today <= i.open.start) return undefined;
  if (i.todayFlow && i.todayFlow !== 'none' && i.todayFlow !== 'spotting') return undefined;
  if (i.notYetOn === i.today && !i.forced) return undefined;
  return { where: i.today <= next.i80.hi ? (i.today < next.point ? 'inRange' : 'past') : 'late' };
}
