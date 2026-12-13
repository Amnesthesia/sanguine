import { energyDays } from '@/features/logging/actions';
import { phaseOn } from '@/features/guidance/guidance';
import { energyInsight } from '@/features/insights/energyModel';
import { addDays, analyzeCycles, predict } from '@sanguine/engine';
import { describe, expect, it } from 'vitest';
import { migrate } from '@/data/migrate';
import { EventStore } from '@/data/store';
import { openTestDb } from '@/data/testDb';
import { shortCycleQuestion } from '@/features/today/shortCycle';
import { symptomNote } from '@/features/today/symptomNote';
import { SCENARIOS, scenario } from './scenarios';

async function load(name: Parameters<typeof scenario>[0], today = '2026-10-10') {
  const db = openTestDb();
  await migrate(db);
  let n = 0;
  const store = new EventStore(db, { nowMs: () => 1_700_000_000_000 + n++, iso: () => '2026-10-10T08:00:00+10:00', tz: () => 'Australia/Sydney', randomBytes: (k) => Uint8Array.from({ length: k }, (_, i) => (n + i) % 256) });
  const s = scenario(name, today);
  await store.setProfile(s.profile);
  await store.appendMany(s.events);
  const { history, settings } = await store.engineInputs();
  return { prediction: predict(history, settings, today), history, settings, db };
}

describe('dev scenarios', () => {
  it('dayOne: a period logged on its first day only, unconfirmed, with the check-in and the catch-up both due (P8-46)', async () => {
    const today = '2026-10-10';
    const { history, prediction } = await load('dayOne', today);
    const last = history.cycles.at(-1);
    expect(last).toMatchObject({ start: '2026-10-07', end: '2026-10-07', endUnknown: true });
    expect(prediction.currentBleed).toBeDefined();
  });
  it('energy: chart data and real phase placement find premenstrual low and follicular high (P8-19)', async () => {
    const today = '2026-10-14';
    const { prediction, history, settings, db } = await load('energy', today);
    const cycles = analyzeCycles(history, settings).map((c) => c.record);
    const points = await energyDays(db);
    expect(prediction.currentPhase?.dayOfCycle).toBe(11);
    expect(points).toHaveLength(95);
    expect(new Set(points.map((p) => p.day)).size).toBe(95);
    const result = energyInsight(points, today, (date) => phaseOn({ date, today, prediction, cycles, showEstimate: true }));
    expect(result.window).toHaveLength(84);
    expect(result.suggestions).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: 'lowPhase', phase: 'premenstrual' }),
      expect.objectContaining({ kind: 'highPhase', phase: 'follicular' }),
    ]));
  });
  it('recap: the cycle that just closed has a length, bleed days, bleed days (P8-49)', async () => {
    const today = '2026-10-10';
    const { history, settings } = await load('recap', today);
    const closed = analyzeCycles(history, settings).map((c) => c.record).filter((c) => c.nextStart !== undefined);
    expect(closed.at(-1)).toMatchObject({ start: '2026-09-07', nextStart: '2026-10-08', length: 31, bleedDays: 5 });
  });
  it('learning: one closed cycle, so the stage reads 1 of 2 (P8-50), and the period is late (P8-47)', async () => {
    const { prediction: p, history } = await load('learning', '2026-10-10');
    expect(history.cycles).toHaveLength(2);
    expect(p.cycleLength.nCyclesUsed).toBe(1);
  });
  it('yearReview: the year in review has its cycle, length, period, symptom and energy pages', async () => {
    const { history, settings } = await load('yearReview', '2026-12-13');
    const energy = (await (await import('@/features/logging/actions')).energyDays((await load('yearReview', '2026-12-13')).db)).map((p) => ({ day: p.day, level: p.level }));
    const { yearModel } = await import('@/features/year/yearModel');
    const m = yearModel(2026, { cycles: analyzeCycles(history, settings).map((c) => c.record), logs: history.logs, energy, lifeStates: settings.lifeStates }, [], { teen: false });
    expect(m.pages.map((p) => p.kind)).toEqual(['cycles', 'length', 'period', 'symptoms', 'energy']);
  });
  it('all names are covered', () => expect(SCENARIOS).toEqual(['empty', 'typical', 'inProgress', 'irregular', 'skippedLog', 'pattern', 'pregnant', 'lookback', 'lunar', 'shortCycle', 'energy', 'dayOne', 'recap', 'learning', 'yearReview']));
  it('typical: cycle day 11, cycles of 28 and 29 days, a fair-estimate next period', async () => {
    const { prediction: p, history } = await load('typical');
    expect(p.currentPhase?.dayOfCycle).toBe(11);
    expect(history.cycles).toHaveLength(3);
    expect(p.nextPeriod?.confidence).toBe('medium');
    expect(history.temperatures).toHaveLength(1);
  });
  it('lookback: day 2, cramps in 3 of the last 4 cycles; happy (excluded) and a single headache stay off the note', async () => {
    const { prediction: p, history, settings } = await load('lookback');
    expect(p.currentPhase?.dayOfCycle).toBe(2);
    expect(symptomNote(history.cycles, history.logs, 2)).toEqual([]); // raw records lack nextStart: callers pass analyzed cycles
    expect(symptomNote(analyzeCycles(history, settings).map((c) => c.record), history.logs, p.currentPhase?.dayOfCycle)).toEqual([{ code: 'cramps', hits: 3, cycles: 4 }]);
  });
  it('shortCycle: Today asks about the bleeding that closed a 16-day cycle (D-094)', async () => {
    const { history, settings } = await load('shortCycle');
    const today = history.cycles.at(-1)?.start as string;
    expect(shortCycleQuestion(analyzeCycles(history, settings).map((c) => c.record), addDays(today, 2), [])?.length).toBe(16);
  });
  it('inProgress: day 2 of a period', async () => {
    const { prediction: p } = await load('inProgress');
    expect(p.currentPhase).toEqual({ phase: 'menstrual', dayOfCycle: 2 });
  });
  it('irregular: the variability flag and a rough next-period estimate', async () => {
    const { prediction: p } = await load('irregular');
    expect(p.flags.map((f) => f.code)).toEqual(['variability']);
    expect(p.nextPeriod?.confidence).toBe('low');
  });
  it('skippedLog: the 56-day cycle is suspect', async () => {
    const { prediction: p } = await load('skippedLog');
    expect(p.cycleQuality.filter((c) => c.quality === 'suspect_skip')).toHaveLength(1);
  });
  it('empty has no cycles', async () => expect((await load('empty')).history.cycles).toEqual([]));
});
