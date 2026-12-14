import { addDays, type DailyLog, type EngineSettings, type History, type ISODate, type Prediction, predict } from '@sanguine/engine';
import { describe, expect, it } from 'vitest';
import { periodStartCard, stillBleedingCard } from './periodCheck';

const S: EngineSettings = { lifeStates: [], recencyLambda: 1, window: 12 };
/** Four 28-day cycles of 5 bleed days, then the open period from `start` with `logged` days. */
function hist(start: ISODate, logged: number): History {
  const starts = [-84, -56, -28].map((k) => addDays(start, k));
  const cycles = [...starts.map((s, i) => ({ id: `c${i}`, start: s, end: addDays(s, 4), quality: 'valid' as const })), { id: 'open', start, end: addDays(start, logged - 1), quality: 'valid' as const }];
  const logs: DailyLog[] = [...starts.flatMap((s) => Array.from({ length: 5 }, (_, k): DailyLog => ({ date: addDays(s, k), flow: 'medium', flowKind: 'period' }))), ...Array.from({ length: logged }, (_, k): DailyLog => ({ date: addDays(start, k), flow: 'medium', flowKind: 'period' }))];
  return { cycles, temperatures: [], lh: [], mucus: [], cervix: [], logs };
}
const start = '2026-10-01' as ISODate;
const inputs = (today: ISODate, o: { logged?: number; todayFlow?: string; suspended?: boolean; h?: History } = {}) => {
  const h = o.h ?? hist(start, o.logged ?? 1);
  const prediction = predict(h, S, today);
  return { prediction: o.suspended ? ({ ...prediction, suspended: { reason: 'pregnant' } } as Prediction) : prediction, open: h.cycles.at(-1), logs: h.logs, today, todayFlow: o.todayFlow };
};

describe('stillBleedingCard: "Still bleeding?" while the estimate says the period may go on (P8-46 b)', () => {
  it('shows from the day after the last logged day to the end of the 80% range, with the period day', () => {
    const p = inputs(addDays(start, 2)).prediction;
    expect(p.currentBleed?.i80.hi).toBe(addDays(start, 4));
    expect(stillBleedingCard(inputs(addDays(start, 1)))).toMatchObject({ day: 2, yesterdayOpen: false });
    expect(stillBleedingCard(inputs(addDays(start, 2)))).toMatchObject({ day: 3, yesterdayOpen: true });
    expect(stillBleedingCard(inputs(addDays(start, 4)))?.day).toBe(5);
  });
  it('is hidden on the last logged day, past the range, when today has a flow, or while estimates are paused', () => {
    expect(stillBleedingCard(inputs(start))).toBeUndefined();
    expect(stillBleedingCard(inputs(addDays(start, 5)))).toBeUndefined();
    expect(stillBleedingCard(inputs(addDays(start, 2), { todayFlow: 'light' }))).toBeUndefined();
    expect(stillBleedingCard(inputs(addDays(start, 2), { todayFlow: 'none' }))).toBeUndefined();
    expect(stillBleedingCard(inputs(addDays(start, 2), { suspended: true }))).toBeUndefined();
  });
  it('is hidden once the estimate has the period over: she logged as many days as usual, or a no-flow day', () => {
    expect(stillBleedingCard(inputs(addDays(start, 6), { logged: 5 }))).toBeUndefined();
    const h = hist(start, 2);
    h.logs.push({ date: addDays(start, 2), flow: 'none', flowKind: 'period' });
    expect(stillBleedingCard(inputs(addDays(start, 3), { h }))).toBeUndefined();
  });
  it('is hidden for bleeding that is not a period', () => {
    const h = hist(start, 1);
    h.logs = h.logs.map((l) => (l.date === start ? { ...l, flowKind: 'withdrawal_bleed' as const } : l));
    expect(stillBleedingCard(inputs(addDays(start, 2), { h }))).toBeUndefined();
  });
  it('does not say "yesterday" when yesterday already has a flow of its own', () => {
    const h = hist(start, 1);
    h.logs.push({ date: addDays(start, 1), flow: 'light', flowKind: 'intermenstrual' });
    expect(stillBleedingCard(inputs(addDays(start, 2), { h }))?.yesterdayOpen).toBe(false);
  });
  it('shows nothing without a prediction', () => {
    expect(stillBleedingCard({ prediction: undefined, open: undefined, logs: [], today: start, todayFlow: undefined })).toBeUndefined();
  });
});

describe('periodStartCard: "Has your period started?" around the expected start (P8-48)', () => {
  const p = predict(hist(start, 5), S, '2026-10-20').nextPeriod as NonNullable<Prediction['nextPeriod']>;
  const at = (today: ISODate, o: Parameters<typeof inputs>[1] & { notYetOn?: ISODate; forced?: boolean } = {}) => periodStartCard({ ...inputs(today, { logged: 5, ...o }), ...(o.notYetOn ? { notYetOn: o.notYetOn } : {}), ...(o.forced ? { forced: true } : {}) });
  it('shows inside the 80% range, on and past the most likely day and in the late state, not before the range opens', () => {
    expect(at(addDays(p.i80.lo, -1))).toBeUndefined();
    expect(at(p.i80.lo)).toBeDefined();
    expect(at(p.point)).toBeDefined();
    expect(at(p.i80.hi)).toBeDefined();
    expect(at(addDays(p.i80.hi, 1))).toBeDefined();
    expect(at(addDays(p.i80.hi, 20))).toBeDefined();
  });
  it('"Not yet" hides it for the rest of that day only', () => {
    expect(at(p.point, { notYetOn: p.point })).toBeUndefined();
    expect(at(addDays(p.point, 1), { notYetOn: p.point })).toBeDefined();
  });
  it('a reminder action forces it open past "Not yet", but never while paused or once a period has started', () => {
    expect(at(p.point, { notYetOn: p.point, forced: true })).toBeDefined();
    expect(at(p.point, { forced: true, suspended: true })).toBeUndefined();
    expect(at(p.point, { forced: true, todayFlow: 'medium' })).toBeUndefined();
  });
  it('is hidden while estimates are paused and when today already has a period flow, but not for spotting', () => {
    expect(at(p.point, { suspended: true })).toBeUndefined();
    expect(at(p.point, { todayFlow: 'heavy' })).toBeUndefined();
    expect(at(p.point, { todayFlow: 'spotting' })).toBeDefined();
  });
  it('is hidden once a period start is logged since the range opened', () => {
    const h = hist(addDays(p.i80.lo, 1), 1);
    expect(periodStartCard({ ...inputs(p.point, { h }), prediction: predict(hist(start, 5), S, p.point) })).toBeUndefined();
  });
  it('shows nothing without a prediction or any cycle', () => {
    expect(periodStartCard({ prediction: undefined, open: undefined, logs: [], today: start, todayFlow: undefined })).toBeUndefined();
  });
});
