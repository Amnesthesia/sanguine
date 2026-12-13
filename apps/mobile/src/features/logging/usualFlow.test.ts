import { addDays, type DailyLog, type History } from '@sanguine/engine';
import { describe, expect, it } from 'vitest';
import { usualFlow } from './usualFlow';

type Level = NonNullable<DailyLog['flow']>;
/** Periods start every 28 days from 1 Jan; `days[i]` are the flow levels of period i, oldest first. */
function hist(days: Level[][], o: { kind?: DailyLog['flowKind']; quality?: 'valid' | 'suspect_short' } = {}): History {
  const cycles = days.map((d, i) => ({ id: `c${i}`, start: addDays('2026-01-01', i * 28), end: addDays('2026-01-01', i * 28 + d.length - 1), quality: o.quality ?? ('valid' as const) }));
  const logs = days.flatMap((d, i) => d.map((flow, k): DailyLog => ({ date: addDays('2026-01-01', i * 28 + k), flow, flowKind: o.kind ?? 'period' })));
  return { cycles, temperatures: [], lh: [], mucus: [], cervix: [], logs };
}

describe('usualFlow: the flow she most often has on a period day (P8-46, P8-48)', () => {
  it('is the most common level on that day across her periods', () => {
    const h = hist([['heavy', 'medium'], ['heavy', 'light'], ['medium', 'light']]);
    expect(usualFlow(1, h)).toBe('heavy');
    expect(usualFlow(2, h)).toBe('light');
  });
  it('a tie goes to the more recent period', () => {
    expect(usualFlow(1, hist([['heavy'], ['heavy'], ['light'], ['light']]))).toBe('light');
    expect(usualFlow(1, hist([['light'], ['light'], ['heavy'], ['heavy']]))).toBe('heavy');
  });
  it('gives no hint with fewer than two periods that logged that day', () => {
    expect(usualFlow(1, hist([['heavy']]))).toBeUndefined();
    expect(usualFlow(3, hist([['heavy', 'medium', 'light'], ['heavy', 'medium']]))).toBeUndefined();
    expect(usualFlow(1, hist([]))).toBeUndefined();
  });
  it('looks at the last six valid periods only', () => {
    const old: Level[][] = [['heavy'], ['heavy'], ['heavy']];
    const recent: Level[][] = [['light'], ['light'], ['medium'], ['medium'], ['light'], ['light']];
    expect(usualFlow(1, hist([...old, ...recent]))).toBe('light'); // 4 light, 2 medium among the last six; the older heavies do not count
  });
  it('skips periods set aside, other kinds of bleeding, no-flow days and days past the logged end', () => {
    expect(usualFlow(1, hist([['heavy'], ['heavy']], { quality: 'suspect_short' }))).toBeUndefined();
    expect(usualFlow(1, hist([['heavy'], ['heavy']], { kind: 'intermenstrual' }))).toBeUndefined();
    expect(usualFlow(2, hist([['heavy', 'none'], ['heavy', 'none']]))).toBeUndefined();
    expect(usualFlow(3, hist([['heavy', 'heavy'], ['heavy', 'heavy']]))).toBeUndefined();
  });
  it('leaves out the period in progress when told to', () => {
    const h = hist([['light'], ['light'], ['heavy']]);
    expect(usualFlow(1, h, { excludeStart: '2026-02-26' })).toBe('light');
    expect(usualFlow(1, hist([['heavy'], ['heavy'], ['light']]))).toBe('heavy');
    expect(usualFlow(1, hist([['heavy'], ['light']]), { excludeStart: '2026-01-29' })).toBeUndefined(); // one period left: no hint
  });
  it('is a spotting level when that is what she logs', () => {
    expect(usualFlow(5, hist([['heavy', 'medium', 'medium', 'light', 'spotting'], ['heavy', 'medium', 'medium', 'light', 'spotting']]))).toBe('spotting');
  });
  it('never returns a start date it was not given: it only reads the history', () => {
    const h = hist([['light'], ['light']]);
    const before = JSON.stringify(h);
    usualFlow(1, h);
    expect(JSON.stringify(h)).toBe(before);
  });
});
