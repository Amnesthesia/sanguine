import { addDays, type CycleRecord, type DailyLog, type ISODate } from '@sanguine/engine';
import { describe, expect, it } from 'vitest';
import { CATCH_UP_WINDOW_DAYS, catchUpDays, catchUpQuestion, toggleCatchUpDay } from './catchUp';

const D0 = '2026-09-01' as ISODate;
/** Closed periods of the given bleed lengths, 28 days apart from 1 Sep, then the open one (`open` logged days from `openStart`). */
function setup(closed: number[], open: { start?: ISODate; logged: number; kind?: DailyLog['flowKind']; extra?: DailyLog[] }) {
  const records: CycleRecord[] = closed.map((b, i) => ({ id: `c${i}`, start: addDays(D0, i * 28), end: addDays(D0, i * 28 + b - 1), bleedDays: b, nextStart: addDays(D0, (i + 1) * 28), length: 28, quality: 'valid' as const }));
  const start = open.start ?? addDays(D0, closed.length * 28);
  const end = addDays(start, open.logged - 1);
  records.push({ id: 'open', start, end, ...(open.logged === 1 ? { endUnknown: true } : {}), quality: 'valid' });
  const logs: DailyLog[] = [
    ...closed.flatMap((b, i) => Array.from({ length: b }, (_, k): DailyLog => ({ date: addDays(D0, i * 28 + k), flow: 'medium', flowKind: 'period' }))),
    ...Array.from({ length: open.logged }, (_, k): DailyLog => ({ date: addDays(start, k), flow: 'medium', flowKind: open.kind ?? 'period' })),
    ...(open.extra ?? []),
  ];
  return { records, logs, start, end };
}
const ask = (s: ReturnType<typeof setup>, today: ISODate, answered: string[] = []) => catchUpQuestion({ records: s.records, logs: s.logs, today, answered });

describe('catchUpQuestion: when to offer filling in the rest of a period (P8-46 c)', () => {
  const s = setup([5, 5, 5, 5], { logged: 1 });
  it('offers the days after the last logged one up to her usual length once two days have passed', () => {
    const q = ask(s, addDays(s.start, 4));
    expect(q).toMatchObject({ cycleId: 'open', usualDays: 5, from: addDays(s.start, 1), to: addDays(s.start, 4) });
    expect(q?.days).toEqual([1, 2, 3, 4].map((k) => addDays(s.start, k)));
    expect(q?.hasHistory).toBe(true);
  });
  it('stops at her usual length, never past today', () => {
    expect(ask(s, addDays(s.start, 9))?.to).toBe(addDays(s.start, 4)); // usual 5 days: day 5 is the last
    expect(ask(s, addDays(s.start, 2))?.days).toEqual([addDays(s.start, 1), addDays(s.start, 2)]);
  });
  it('waits until two days have passed since the last logged day', () => {
    expect(ask(s, s.start)).toBeUndefined();
    expect(ask(s, addDays(s.start, 1))).toBeUndefined();
    expect(ask(s, addDays(s.start, 2))).toBeDefined();
  });
  it('is not asked once the period has as many logged days as her shortest of the last six', () => {
    const short = setup([3, 5, 6, 5], { logged: 3 });
    expect(ask(short, addDays(short.start, 6))).toBeUndefined(); // shortest is 3 and 3 are logged
    const less = setup([3, 5, 6, 5], { logged: 2 });
    expect(ask(less, addDays(less.start, 6))?.days).toEqual([addDays(less.start, 2), addDays(less.start, 3), addDays(less.start, 4)]); // usual: median 5
  });
  it('uses two days with no history: only a one-day period is asked about, with no "usual" claim', () => {
    const one = setup([], { logged: 1 });
    const q = ask(one, addDays(one.start, 3));
    expect(q).toMatchObject({ usualDays: 5, hasHistory: false });
    expect(q?.days).toHaveLength(3);
    const two = setup([], { logged: 2 });
    expect(ask(two, addDays(two.start, 5))).toBeUndefined();
  });
  it('is not asked after an answer for this period, once she logged the end, or after the window', () => {
    expect(ask(s, addDays(s.start, 4), ['open'])).toBeUndefined();
    expect(ask(s, addDays(s.start, 4), ['c0'])).toBeDefined(); // another period's answer does not count
    const ended = setup([5, 5, 5, 5], { logged: 1, extra: [{ date: addDays(s.start, 1), flow: 'none', flowKind: 'period' }] });
    expect(ask(ended, addDays(ended.start, 4))).toBeUndefined();
    expect(ask(s, addDays(s.start, CATCH_UP_WINDOW_DAYS))).toBeUndefined();
    expect(ask(s, addDays(s.start, CATCH_UP_WINDOW_DAYS - 1))).toBeDefined();
  });
  it('is not asked while estimates are paused by a life state', () => {
    expect(catchUpQuestion({ records: s.records, logs: s.logs, today: addDays(s.start, 4), answered: [], paused: true })).toBeUndefined();
  });
  it('is not asked for bleeding that is not a period, with no period, or before it started', () => {
    const wb = setup([5, 5], { logged: 1, kind: 'withdrawal_bleed' });
    expect(ask(wb, addDays(wb.start, 4))).toBeUndefined();
    expect(catchUpQuestion({ records: [], logs: [], today: D0, answered: [] })).toBeUndefined();
    expect(ask(s, addDays(s.start, -1))).toBeUndefined();
  });
  it('leaves out days that already carry a flow of another kind', () => {
    const x = setup([5, 5, 5, 5], { logged: 1, extra: [{ date: addDays(s.start, 2), flow: 'light', flowKind: 'intermenstrual' }] });
    expect(ask(x, addDays(x.start, 4))?.days).toEqual([addDays(x.start, 1), addDays(x.start, 3), addDays(x.start, 4)]);
  });
  it('ignores a one-day period in her history (its end was never confirmed) when finding the shortest', () => {
    const h = setup([5, 5, 5], { logged: 1 });
    h.records.splice(1, 0, { id: 'one', start: addDays(D0, 10), end: addDays(D0, 10), endUnknown: true, quality: 'valid', nextStart: addDays(D0, 20), length: 10 });
    expect(ask(h, addDays(h.start, 4))?.usualDays).toBe(5);
  });
});

describe('catchUpDays: "Fill in to here" from a half-filled calendar day', () => {
  const s = setup([5, 5, 5], { logged: 2 });
  it('is every unlogged day after the last logged one up to that day, whatever the trigger says', () => {
    expect(catchUpDays({ records: s.records, logs: s.logs, today: addDays(s.start, 4), upTo: addDays(s.start, 3) })?.days).toEqual([addDays(s.start, 2), addDays(s.start, 3)]);
  });
  it('never reaches past today or back before the last logged day', () => {
    expect(catchUpDays({ records: s.records, logs: s.logs, today: addDays(s.start, 2), upTo: addDays(s.start, 4) })?.days).toEqual([addDays(s.start, 2)]);
    expect(catchUpDays({ records: s.records, logs: s.logs, today: addDays(s.start, 4), upTo: addDays(s.start, 1) })).toBeUndefined();
    expect(catchUpDays({ records: [], logs: [], today: D0, upTo: D0 })).toBeUndefined();
  });
});

describe('toggleCatchUpDay: the chosen days stay one run from the last logged day', () => {
  it('switching a day off drops it and every later day; switching one on brings back the earlier ones', () => {
    expect(toggleCatchUpDay(4, 1, false)).toBe(1);
    expect(toggleCatchUpDay(4, 3, false)).toBe(3);
    expect(toggleCatchUpDay(1, 3, true)).toBe(4);
    expect(toggleCatchUpDay(0, 0, true)).toBe(1);
    expect(toggleCatchUpDay(1, 0, false)).toBe(0);
  });
});
