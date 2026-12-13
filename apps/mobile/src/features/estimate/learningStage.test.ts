import { NEXT_HIGH_MIN_CYCLES, NEXT_MEDIUM_MIN_CYCLES, type Prediction } from '@sanguine/engine';
import { describe, expect, it } from 'vitest';
import { learningStage } from './learningStage';

const p = (n: number, extra: Partial<Prediction> = {}): Prediction => ({
  engineVersion: 'x', asOf: '2026-12-13', cycleLength: { mean: 28, sd: 2, nu: 5, scale: 2, nCyclesUsed: n }, flags: [], cycleQuality: [],
  nextPeriod: { point: '2027-01-01', i80: { lo: '2026-12-30', hi: '2027-01-03' }, i95: { lo: '2026-12-28', hi: '2027-01-05' }, confidence: 'low', daysOfDataUsed: 28 },
  ...extra,
});

describe('learningStage', () => {
  it('the thresholds are the engine\'s own, not copies', () => {
    expect(learningStage(p(0), true)).toMatchObject({ stage: 'learning', of: NEXT_MEDIUM_MIN_CYCLES });
    expect(learningStage(p(NEXT_MEDIUM_MIN_CYCLES), true)).toMatchObject({ stage: 'sharper', of: NEXT_HIGH_MIN_CYCLES });
  });
  it('fewer than the first threshold: learning, with the count', () => {
    expect(learningStage(p(0), true)).toEqual({ stage: 'learning', n: 0, of: 2 });
    expect(learningStage(p(1), true)).toEqual({ stage: 'learning', n: 1, of: 2 });
  });
  it('from the first threshold up to the second: getting sharper', () => {
    expect(learningStage(p(2), true)).toEqual({ stage: 'sharper', n: 2, of: 6 });
    expect(learningStage(p(5), true)).toEqual({ stage: 'sharper', n: 5, of: 6 });
  });
  it('at the second threshold and beyond (an import of six cycles or more): no stage', () => {
    expect(learningStage(p(6), true)).toBeUndefined();
    expect(learningStage(p(78), true)).toBeUndefined();
  });
  it('nothing logged, no prediction or a paused estimate: no stage', () => {
    expect(learningStage(undefined, true)).toBeUndefined();
    expect(learningStage(p(1), false)).toBeUndefined();
    expect(learningStage(p(1, { suspended: { reason: 'pregnant' } }), true)).toBeUndefined();
    expect(learningStage(p(1, { nextPeriod: undefined }), true)).toBeUndefined();
  });
});
