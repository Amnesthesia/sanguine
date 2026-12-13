import { describe, expect, it } from 'vitest';
import { type EstimateSnapshot, explainChange } from './explainChange';

const snap = (o: Partial<EstimateSnapshot> = {}): EstimateSnapshot => ({
  key: 'a', suspended: false, closed: 3, lastClosedLength: 28, setAside: {}, lifeKey: '',
  next: { point: '2026-10-29', lo: '2026-10-27', hi: '2026-10-31' }, ...o,
});
const SHOW = { showOvulation: true };

describe('explainChange', () => {
  it('says nothing when no shown estimate moved', () => {
    expect(explainChange(snap(), snap({ key: 'b' }), SHOW)).toBeNull();
  });
  it('says nothing when the inputs are the same (the day rolled over)', () => {
    expect(explainChange(snap(), snap({ next: { point: '2026-11-02', lo: '2026-10-31', hi: '2026-11-04' } }), SHOW)).toBeNull();
  });
  it('says nothing for a one-day shift of a range edge with the most likely day unchanged', () => {
    expect(explainChange(snap(), snap({ key: 'b', next: { point: '2026-10-29', lo: '2026-10-26', hi: '2026-10-31' } }), SHOW)).toBeNull();
    expect(explainChange(snap(), snap({ key: 'b', next: { point: '2026-10-29', lo: '2026-10-27', hi: '2026-11-01' } }), SHOW)).toBeNull();
  });
  it('says nothing with no estimate before, after, or while an estimate is paused', () => {
    const moved = { key: 'b', next: { point: '2026-11-02', lo: '2026-10-31', hi: '2026-11-04' } };
    expect(explainChange(snap({ next: undefined as never }), snap(moved), SHOW)).toBeNull();
    expect(explainChange(snap(), snap({ ...moved, suspended: true }), SHOW)).toBeNull();
    expect(explainChange(snap({ suspended: true }), snap(moved), SHOW)).toBeNull();
  });

  const moved = { key: 'b', next: { point: '2026-11-02', lo: '2026-10-31', hi: '2026-11-04' } };
  it('a cycle closed at N days', () => {
    const c = explainChange(snap(), snap({ ...moved, closed: 4, lastClosedLength: 33 }), SHOW);
    expect(c).toEqual({ what: 'next', before: { point: '2026-10-29', lo: '2026-10-27', hi: '2026-10-31' }, after: moved.next, reason: { code: 'cycleClosed', days: 33 } });
  });
  it('a closed cycle that narrows the range reads as narrowed, in days', () => {
    const c = explainChange(snap({ next: { point: '2026-10-29', lo: '2026-10-25', hi: '2026-11-02' } }), snap({ key: 'b', closed: 4, next: { point: '2026-10-31', lo: '2026-10-29', hi: '2026-11-02' } }), SHOW);
    expect(c?.reason).toEqual({ code: 'narrowed', from: 9, to: 5 });
  });
  it('a cycle set aside names its quality', () => {
    expect(explainChange(snap(), snap({ ...moved, closed: 4, setAside: { c4: 'suspect_short' } }), SHOW)?.reason).toEqual({ code: 'setAside', quality: 'suspect_short' });
    expect(explainChange(snap(), snap({ ...moved, setAside: { c2: 'user_excluded' } }), SHOW)?.reason).toEqual({ code: 'setAside', quality: 'user_excluded' });
    // already set aside before: not news
    expect(explainChange(snap({ setAside: { c2: 'user_excluded' } }), snap({ ...moved, setAside: { c2: 'user_excluded' } }), SHOW)?.reason.code).toBe('fallback');
  });
  it('a life state change', () => {
    expect(explainChange(snap(), snap({ ...moved, lifeKey: 'postpartum' }), SHOW)?.reason).toEqual({ code: 'lifeState' });
  });
  it('two or more cycles arriving at once were imported', () => {
    expect(explainChange(snap({ closed: 1 }), snap({ ...moved, closed: 9 }), SHOW)?.reason).toEqual({ code: 'imported', count: 8 });
  });
  it('the fallback', () => {
    expect(explainChange(snap(), snap(moved), SHOW)?.reason).toEqual({ code: 'fallback' });
  });

  describe('the end of this period', () => {
    const end = { point: '2026-10-05', lo: '2026-10-04', hi: '2026-10-07' };
    it('is reported when only it moved', () => {
      const c = explainChange(snap({ end }), snap({ key: 'b', end: { point: '2026-10-07', lo: '2026-10-05', hi: '2026-10-09' } }), SHOW);
      expect(c?.what).toBe('end');
    });
    it('the next period wins when both moved', () => {
      expect(explainChange(snap({ end }), snap({ ...moved, end: { point: '2026-10-07', lo: '2026-10-05', hi: '2026-10-09' } }), SHOW)?.what).toBe('next');
    });
  });

  describe('ovulation', () => {
    const ov = (point: string, basis: string) => ({ point, lo: point, hi: point, basis });
    const before = snap({ ovulation: ov('2026-11-10', 'calendar') });
    const after = snap({ key: 'b', ovulation: ov('2026-11-13', 'lh') });
    it('is reported with the signal that now places it', () => {
      expect(explainChange(before, after, SHOW)).toMatchObject({ what: 'ovulation', reason: { code: 'ovulation', signal: 'lh' } });
      expect(explainChange(before, snap({ key: 'b', ovulation: ov('2026-11-13', 'bbt') }), SHOW)?.reason).toEqual({ code: 'ovulation', signal: 'bbt' });
      expect(explainChange(before, snap({ key: 'b', ovulation: ov('2026-11-13', 'mucus') }), SHOW)?.reason).toEqual({ code: 'ovulation', signal: 'other' });
    });
    it('a calendar estimate that moved is the fallback', () => {
      expect(explainChange(before, snap({ key: 'b', ovulation: ov('2026-11-13', 'calendar') }), SHOW)?.reason).toEqual({ code: 'fallback' });
    });
    it('is never mentioned where it is not shown (teen mode, hidden)', () => {
      expect(explainChange(before, after, { showOvulation: false })).toBeNull();
    });
    it('does not surface in the next-period line either when hidden', () => {
      const c = explainChange(before, snap({ ...moved, ovulation: ov('2026-11-13', 'lh') }), { showOvulation: false });
      expect(c?.what).toBe('next');
      expect(c?.reason.code).not.toBe('ovulation');
    });
  });
});
