import { describe, expect, it } from 'vitest';
import { migrate } from '@/data/migrate';
import { EventStore } from '@/data/store';
import { openTestDb } from '@/data/testDb';
import { symptomCounts, symptomOrder, SYMPTOM_WINDOW_DAYS } from './symptomOrder';

describe('symptomOrder (P8-57)', () => {
  const visible = ['cramps', 'headache', 'bloating', 'mood', 'acne'];
  it('puts the most logged first', () => {
    expect(symptomOrder(visible, { acne: 5, headache: 2 })).toEqual(['acne', 'headache', 'cramps', 'bloating', 'mood']);
  });
  it('ties keep the catalogue order, and so does a symptom never logged', () => {
    expect(symptomOrder(visible, { mood: 3, bloating: 3, cramps: 1, headache: 1 })).toEqual(['bloating', 'mood', 'cramps', 'headache', 'acne']);
    expect(symptomOrder(visible, {})).toEqual(visible);
  });
  it('only reorders what is visible and ignores counts of hidden symptoms', () => {
    expect(symptomOrder(['cramps', 'mood'], { acne: 9, mood: 1 })).toEqual(['mood', 'cramps']);
  });
  it('does not change its input and is stable when run again', () => {
    const v = [...visible];
    const once = symptomOrder(v, { acne: 2 });
    expect(v).toEqual(visible);
    expect(symptomOrder(once, { acne: 2 })).toEqual(once);
  });
});

describe('symptomCounts', () => {
  it('counts the days each symptom was logged in the last 90 days', async () => {
    const db = openTestDb();
    await migrate(db);
    let n = 0;
    const store = new EventStore(db, { nowMs: () => 1_700_000_000_000 + n++, iso: () => '2026-10-17T08:00:00+10:00', tz: () => 'Australia/Sydney', randomBytes: (k) => Uint8Array.from({ length: k }, (_, i) => (n + i) % 256) });
    const log = (day: string, ...codes: string[]) => store.appendMany(codes.map((code) => ({ kind: 'symptom', payload: { day, code, intensity: 1 } })));
    await log('2026-10-17', 'cramps', 'mood');
    await log('2026-10-10', 'cramps');
    await log('2026-07-20', 'mood'); // 89 days back: inside
    await log('2026-07-10', 'mood'); // 99 days back: outside
    expect(SYMPTOM_WINDOW_DAYS).toBe(90);
    expect(await symptomCounts(db, '2026-10-17')).toEqual({ cramps: 2, mood: 2 });
  });
});
