import type { ISODate } from '@sanguine/engine';
import { describe, expect, it } from 'vitest';
import { daysBetween, periodEditDiff } from './periodEditDiff';

const set = (...d: string[]) => new Set(d as ISODate[]);
const TODAY = '2026-11-18' as ISODate;
const diff = (before: Set<ISODate>, painted: Set<ISODate>) => periodEditDiff(before, painted, TODAY);

describe('periodEditDiff', () => {
  it('nothing painted differently is no change', () => {
    expect(diff(set('2026-11-10', '2026-11-11'), set('2026-11-10', '2026-11-11'))).toEqual({ add: [], remove: [], asks: [] });
  });
  it('adds a run, numbering its days from the run start', () => {
    expect(diff(set(), set('2026-11-03', '2026-11-04', '2026-11-05')).add).toEqual([
      { day: '2026-11-03', periodDay: 1 }, { day: '2026-11-04', periodDay: 2 }, { day: '2026-11-05', periodDay: 3 },
    ]);
  });
  it('extending a run numbers the new days from the run start, not from the first new day', () => {
    expect(diff(set('2026-11-10', '2026-11-11'), set('2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13')).add).toEqual([
      { day: '2026-11-12', periodDay: 3 }, { day: '2026-11-13', periodDay: 4 },
    ]);
  });
  it('trims a run: the unpainted days are removed, nothing is added', () => {
    const d = diff(set('2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13'), set('2026-11-10', '2026-11-11'));
    expect(d.remove).toEqual(['2026-11-12', '2026-11-13']);
    expect(d.add).toEqual([]);
  });
  it('unpainting a middle day splits the run; one missing day is still one run, so nothing is asked', () => {
    const d = diff(set('2026-11-10', '2026-11-11', '2026-11-12'), set('2026-11-10', '2026-11-12'));
    expect(d).toEqual({ add: [], remove: ['2026-11-11'], asks: [] });
  });
  it('a gap of 3 to 7 days made by the edit asks once, naming both starts and a day she painted', () => {
    const d = diff(set('2026-11-01', '2026-11-02'), set('2026-11-01', '2026-11-02', '2026-11-06', '2026-11-07'));
    expect(d.asks).toEqual([{ earlier: '2026-11-01', later: '2026-11-06', askedOn: '2026-11-06' }]);
  });
  it('a gap that was already there is not asked again', () => {
    const before = set('2026-11-01', '2026-11-02', '2026-11-06');
    expect(diff(before, set('2026-11-01', '2026-11-02', '2026-11-06', '2026-11-07')).asks).toEqual([]);
  });
  it('runs more than 7 days apart are two periods without a question', () => {
    expect(diff(set('2026-10-01'), set('2026-10-01', '2026-10-10')).asks).toEqual([]);
  });
  it('an imported day (in before) unpainted is a removal like any other', () => {
    expect(diff(set('2026-09-01', '2026-09-02'), set('2026-09-02')).remove).toEqual(['2026-09-01']);
  });
  it('future days cannot be edited: they are ignored on both sides', () => {
    expect(diff(set('2026-11-19'), set('2026-11-20', '2026-11-18'))).toEqual({ add: [{ day: '2026-11-18', periodDay: 1 }], remove: [], asks: [] });
  });
});

describe('daysBetween', () => {
  it('runs either way and includes both ends', () => {
    expect(daysBetween('2026-11-03' as ISODate, '2026-11-05' as ISODate)).toEqual(['2026-11-03', '2026-11-04', '2026-11-05']);
    expect(daysBetween('2026-11-05' as ISODate, '2026-11-03' as ISODate)).toEqual(['2026-11-03', '2026-11-04', '2026-11-05']);
  });
});
