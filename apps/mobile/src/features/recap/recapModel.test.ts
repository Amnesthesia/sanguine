import { addDays, type CycleRecord, type DailyLog, type ISODate } from '@sanguine/engine';
import { describe, expect, it } from 'vitest';
import { cluster, RECAP_WINDOW_DAYS, recapModel, recapTarget, usualRange } from './recapModel';

const cyc = (start: ISODate, len: number | undefined, over: Partial<CycleRecord> = {}): CycleRecord =>
  ({ id: `c-${start}`, start, ...(len ? { nextStart: addDays(start, len), length: len } : {}), quality: 'valid', bleedDays: 5, ...over }) as CycleRecord;
// five earlier cycles of 28-32 days, then the one being recapped
const past = [cyc('2026-04-01', 28), cyc('2026-04-29', 30), cyc('2026-05-29', 32), cyc('2026-06-30', 29), cyc('2026-07-29', 28)];
const target = cyc('2026-08-26', 31);
const all = [...past, target, cyc('2026-09-26', undefined)];
const log = (date: ISODate, ...codes: string[]): DailyLog => ({ date, symptoms: codes.map((code) => ({ code, intensity: 2 as const })) }) as DailyLog;
const base = { cycle: target, records: all, logs: [] as DailyLog[], energy: [], ledger: undefined, nextRange: undefined };

describe('usualRange', () => {
  it('is the shortest to longest of her last six typical closed cycles before this one, needing three', () => {
    expect(usualRange(all, target)).toEqual({ lo: 28, hi: 32 });
    expect(usualRange([...past.slice(0, 2), target], target)).toBeUndefined();
    expect(usualRange([...past.slice(0, 3), cyc('2026-07-01', 90, { quality: 'suspect_skip' }), target], target)).toEqual({ lo: 28, hi: 32 });
  });
});

describe('recapModel length', () => {
  it('within her usual range', () => expect(recapModel(base).length).toEqual({ kind: 'within', n: 31, lo: 28, hi: 32 }));
  it('longer and shorter', () => {
    expect(recapModel({ ...base, cycle: cyc('2026-08-26', 36) }).length).toEqual({ kind: 'longer', n: 36, lo: 28, hi: 32 });
    expect(recapModel({ ...base, cycle: cyc('2026-08-26', 25) }).length).toEqual({ kind: 'shorter', n: 25, lo: 28, hi: 32 });
  });
  it('plain with fewer than three earlier cycles', () => expect(recapModel({ ...base, records: [target] }).length).toEqual({ kind: 'plain', n: 31 }));
});

describe('recapModel accuracy (ledger row)', () => {
  const row = (lo: ISODate, hi: ISODate, actual: ISODate) => ({ lo80: lo, hi80: hi, actual });
  it('inside the shown range', () => expect(recapModel({ ...base, ledger: row('2026-09-23', '2026-09-27', '2026-09-26') }).accuracy).toEqual({ kind: 'inside', lo: '2026-09-23', hi: '2026-09-27' }));
  it('days after and before it', () => {
    expect(recapModel({ ...base, ledger: row('2026-09-20', '2026-09-24', '2026-09-26') }).accuracy).toEqual({ kind: 'after', days: 2, lo: '2026-09-20', hi: '2026-09-24' });
    expect(recapModel({ ...base, ledger: row('2026-09-28', '2026-10-01', '2026-09-26') }).accuracy).toEqual({ kind: 'before', days: 2, lo: '2026-09-28', hi: '2026-10-01' });
  });
  it('no row yet: no accuracy line, the rest still shows', () => {
    const m = recapModel(base);
    expect(m.accuracy).toBeUndefined();
    expect(m.length.kind).toBe('within');
  });
  it('a cycle set aside makes no accuracy claim, even with a row, and says why', () => {
    const m = recapModel({ ...base, cycle: cyc('2026-08-26', 45, { quality: 'suspect_skip' }), ledger: row('2026-09-23', '2026-09-27', '2026-09-26') });
    expect(m.accuracy).toBeUndefined();
    expect(m.setAside).toBe('suspect_skip');
    expect(m.length.kind).toBe('plain');
  });
});

describe('recapModel bleed', () => {
  it('days, or end not logged for an unconfirmed one-day period (D-167), never "1 day"', () => {
    expect(recapModel(base).bleed).toEqual({ kind: 'days', n: 5 });
    const unknown = cyc('2026-08-26', 31, { endUnknown: true, bleedDays: undefined });
    expect(recapModel({ ...base, cycle: unknown }).bleed).toEqual({ kind: 'unknown' });
  });
  it('nothing when neither is known', () => expect(recapModel({ ...base, cycle: cyc('2026-08-26', 31, { bleedDays: undefined }) }).bleed).toBeUndefined());
});

describe('recapModel symptoms', () => {
  const d = (n: number) => addDays(target.start, n - 1);
  it('names her three most-logged allowed symptoms, with when they clustered, most first', () => {
    const logs = [
      ...[1, 2, 3].map((n) => log(d(n), 'cramps')),
      ...[27, 28, 29].map((n) => log(d(n), 'mood_low')), log(d(10), 'acne'), log(d(11), 'acne'),
      log(d(15), 'bloating'), log(d(5), 'libido'), log(d(6), 'libido'), log(d(7), 'libido'), log(d(8), 'libido'), log(d(9), 'libido'),
      log('2026-01-05', 'headache'), // outside this cycle
    ];
    const s = recapModel({ ...base, logs }).symptoms;
    expect(s.map((x) => x.code)).toEqual(['cramps', 'mood_low', 'acne']);
    expect(s[1]).toEqual({ code: 'mood_low', n: 3, from: 27, to: 29 });
  });
  it('none when none were logged', () => expect(recapModel(base).symptoms).toEqual([]));
  it('one day: no spread', () => expect(recapModel({ ...base, logs: [log(d(4), 'cramps')] }).symptoms).toEqual([{ code: 'cramps', n: 1, from: 4, to: 4 }]));
});

describe('cluster', () => {
  it('is the shortest window holding two thirds of the days', () => {
    expect(cluster([1, 2, 3, 20])).toEqual({ from: 1, to: 3 });
    expect(cluster([5])).toEqual({ from: 5, to: 5 });
    expect(cluster([12, 14])).toEqual({ from: 12, to: 14 });
    expect(cluster([3, 1, 2])).toEqual({ from: 1, to: 3 });
  });
});

describe('recapModel energy and range change', () => {
  it('the curve needs two logged days, as cycle days', () => {
    expect(recapModel({ ...base, energy: [{ day: '2026-08-26', level: 3 }] }).energy).toEqual([]);
    const e = [{ day: '2026-08-27', level: 2 }, { day: '2026-08-30', level: 4 }, { day: '2026-12-01', level: 5 }];
    expect(recapModel({ ...base, energy: e }).energy).toEqual([{ day: 2, level: 2 }, { day: 5, level: 4 }]);
  });
  it('how the next range changed, from the ledger row to the current estimate', () => {
    const ledger = { lo80: '2026-09-20', hi80: '2026-09-27', actual: '2026-09-26' }; // 8 wide
    expect(recapModel({ ...base, ledger, nextRange: { lo: '2026-10-22', hi: '2026-10-26' } }).rangeChange).toEqual({ kind: 'down', now: 5, before: 8 });
    expect(recapModel({ ...base, ledger, nextRange: { lo: '2026-10-20', hi: '2026-10-29' } }).rangeChange).toEqual({ kind: 'up', now: 10, before: 8 });
    expect(recapModel({ ...base, ledger, nextRange: { lo: '2026-10-20', hi: '2026-10-27' } }).rangeChange).toEqual({ kind: 'same', now: 8, before: 8 });
    expect(recapModel({ ...base, nextRange: { lo: '2026-10-22', hi: '2026-10-26' } }).rangeChange).toBeUndefined();
    expect(recapModel({ ...base, ledger }).rangeChange).toBeUndefined();
  });
  it('carries no ovulation or fertile field (teen mode needs nothing hidden)', () => {
    expect(JSON.stringify(recapModel({ ...base, ledger: { lo80: '2026-09-20', hi80: '2026-09-27', actual: '2026-09-26' } }))).not.toMatch(/ovulat|fertile/i);
  });
});

describe('recapTarget', () => {
  it('is the latest closed cycle while it is recent and not dismissed', () => {
    expect(recapTarget(all, '2026-09-28', [])?.id).toBe(target.id);
    expect(recapTarget(all, '2026-09-28', [target.id])).toBeUndefined();
    expect(recapTarget(all, addDays('2026-09-26', RECAP_WINDOW_DAYS + 1), [])).toBeUndefined();
    expect(recapTarget(all, addDays('2026-09-26', RECAP_WINDOW_DAYS), [])?.id).toBe(target.id);
  });
  it('none for an open cycle only or a cycle without a length', () => {
    expect(recapTarget([cyc('2026-09-26', undefined)], '2026-09-28', [])).toBeUndefined();
    expect(recapTarget([], '2026-09-28', [])).toBeUndefined();
  });
});
