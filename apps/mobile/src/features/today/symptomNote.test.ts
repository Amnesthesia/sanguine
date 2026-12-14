import { addDays, type CycleRecord, type DailyLog, type ISODate } from '@sanguine/engine';
import { describe, expect, it } from 'vitest';
import symptomCatalog from '../../../../../copy/symptoms.json';
import { alignOn, NOTE_SYMPTOMS, noteAlign, noteDay, PRE_PERIOD_DAYS, symptomNote, upcomingSymptomRuns } from './symptomNote';
import { predict, type History } from '@sanguine/engine';

// closed cycles oldest first, each `len` days, starting from `first`
function cycles(first: ISODate, lens: number[], quality: CycleRecord['quality'] = 'valid'): CycleRecord[] {
  let s = first;
  return lens.map((len, i) => {
    const c = { id: `c${i}`, start: s, nextStart: addDays(s, len), length: len, quality } as CycleRecord;
    s = addDays(s, len);
    return c;
  });
}
const log = (date: ISODate, ...codes: string[]): DailyLog => ({ date, symptoms: codes.map((code) => ({ code, intensity: 2 as const })) }) as DailyLog;
const at = (c: CycleRecord, day: number) => addDays(c.start, day - 1);

describe('symptomNote', () => {
  const cs = cycles('2026-05-01', [28, 28, 28, 28]);

  it('reports a symptom logged around this cycle day in 3 of the last 4 tracked cycles', () => {
    const logs = [...[2, 1, 3].map((d, i) => log(at(cs[i] as CycleRecord, d), 'cramps')), log(at(cs[3] as CycleRecord, 20), 'acne')];
    expect(symptomNote(cs, logs, 2)).toEqual([{ code: 'cramps', hits: 3, cycles: 4 }]);
  });

  it('counts a cycle once even when the symptom is logged on every day of the window', () => {
    const logs = [1, 2, 3].flatMap((d) => cs.slice(0, 3).map((c) => log(at(c, d), 'cramps')));
    expect(symptomNote(cs, logs, 2)).toEqual([{ code: 'cramps', hits: 3, cycles: 3 }]);
  });

  it('a cycle with no symptom logged at all is a tracking gap and is not counted; one with other symptoms is (D-164)', () => {
    const six = cycles('2026-01-01', [28, 28, 28, 28, 28, 28]);
    const logs = six.slice(0, 3).map((c) => log(at(c, 10), 'headache'));
    expect(symptomNote(six, logs, 10)).toEqual([{ code: 'headache', hits: 3, cycles: 3 }]);
    const tracked = [...logs, ...six.slice(3).map((c) => log(at(c, 20), 'acne'))];
    expect(symptomNote(six, tracked, 10)).toEqual([{ code: 'headache', hits: 3, cycles: 6 }]);
  });

  it('is empty below 3 hits, below half the cycles, or with fewer than 3 tracked cycles', () => {
    const acneAt5 = (c: CycleRecord) => log(at(c, 5), 'acne');
    const other = (c: CycleRecord) => log(at(c, 20), 'fatigue');
    expect(symptomNote(cs, [...cs.slice(0, 2).map(acneAt5), ...cs.slice(2).map(other)], 5)).toEqual([]);
    const seven = cycles('2026-01-01', [28, 28, 28, 28, 28, 28, 28]); // looks back at 6 only
    const others = seven.map(other);
    expect(symptomNote(seven, [...others, ...seven.slice(-6, -3).map(acneAt5)], 5)).toEqual([{ code: 'acne', hits: 3, cycles: 6 }]);
    expect(symptomNote(seven, [...others, ...seven.slice(-6, -4).map(acneAt5)], 5)).toEqual([]);
    const two = cycles('2026-05-01', [28, 28]);
    expect(symptomNote(two, two.map((c) => log(at(c, 2), 'cramps')), 2)).toEqual([]);
  });

  it('looks at the last 6 tracked cycles among the last 12 closed ones', () => {
    const fourteen = cycles('2025-06-01', Array(14).fill(28));
    expect(symptomNote(fourteen, fourteen.slice(0, 3).map((c) => log(at(c, 4), 'fatigue')), 4)).toEqual([]); // older than 12 cycles
    expect(symptomNote(fourteen, fourteen.slice(2, 5).map((c) => log(at(c, 4), 'fatigue')), 4)).toEqual([{ code: 'fatigue', hits: 3, cycles: 3 }]);
  });

  it('no hits beyond the cycle\'s own length (a late cycle shows nothing)', () => {
    const logs = cs.map((c) => log(addDays(c.nextStart as ISODate, 1), 'bloating')); // day 2 of the *next* cycle
    expect(symptomNote(cs, logs, 30)).toEqual([]);
  });

  it('never counts suspect, excluded or open cycles', () => {
    const bad = [...cycles('2026-01-01', [28, 28, 28], 'suspect_skip'), { id: 'open', start: '2026-03-26', quality: 'valid' } as CycleRecord];
    const logs = bad.map((c) => log(at(c, 2), 'cramps'));
    expect(symptomNote(bad, logs, 2)).toEqual([]);
  });

  it('never shows a code outside the allow-list, however often it is logged', () => {
    const logs = cs.map((c) => log(at(c, 2), 'happy', 'low_libido', 'diarrhoea', 'midcycle_spotting', 'mid_cycle_pain', 'hot_flushes'));
    expect(symptomNote(cs, logs, 2)).toEqual([]);
  });

  it('shows at most 2 lines, most frequent first, ties by code', () => {
    const logs = cs.map((c, i) => log(at(c, 2), 'headache', 'cramps', 'acne', ...(i < 3 ? [] : ['fatigue'])));
    expect(symptomNote(cs, logs, 2).map((l) => l.code)).toEqual(['acne', 'cramps']);
  });

  it('is empty without a day of cycle', () => {
    expect(symptomNote(cs, cs.map((c) => log(at(c, 2), 'cramps')), undefined)).toEqual([]);
  });

  it('allow-list holds only catalogued, non-fertility codes (teen mode needs no extra gate)', () => {
    const known = new Set(symptomCatalog.symptoms.map((s) => s.code));
    for (const c of NOTE_SYMPTOMS) expect(known.has(c)).toBe(true);
    for (const c of ['midcycle_spotting', 'mid_cycle_pain', 'low_libido', 'high_libido']) expect(NOTE_SYMPTOMS.has(c)).toBe(false);
    for (const c of ['breast_tenderness', 'pelvic_pain']) expect(NOTE_SYMPTOMS.has(c)).toBe(true); // owner, D-087: nothing is too personal for a logging app
    for (const c of ['pms', 'mood_low', 'irritability']) expect(NOTE_SYMPTOMS.has(c)).toBe(true); // D-164: what Clue imports carry most
  });
});

describe('noteDay', () => {
  it('passes the day through only when the preference is on and Today is predicted or in progress', () => {
    expect(noteDay(true, 'predicted', 11)).toBe(11);
    expect(noteDay(true, 'inProgress', 2)).toBe(2);
    for (const s of ['empty', 'suspended', 'late'] as const) expect(noteDay(true, s, 11)).toBeUndefined();
    expect(noteDay(false, 'predicted', 11)).toBeUndefined();
  });
});

describe('days before the period (D-164)', () => {
  // cycles of 25, 33, 28, 31 days: premenstrual cramps 2 days before each next start drift by cycle day but not by days-before
  const irregular = cycles('2026-01-01', [25, 33, 28, 31]);
  const logs = irregular.map((c) => log(addDays(c.nextStart as ISODate, -2), 'cramps'));

  it('lines premenstrual symptoms up by days before the next start', () => {
    expect(symptomNote(irregular, logs, { before: 2 })).toEqual([{ code: 'cramps', hits: 4, cycles: 4 }]);
    expect(symptomNote(irregular, logs, 26)).toEqual([]); // by cycle day the same logs scatter
  });

  it('a day a week or less before the most likely start is aligned by days before; earlier days by cycle day', () => {
    expect(alignOn('2026-03-20', '2026-03-01', '2026-03-29')).toEqual({ day: 20 });
    expect(alignOn('2026-03-22', '2026-03-01', '2026-03-29')).toEqual({ before: PRE_PERIOD_DAYS });
    expect(alignOn('2026-03-28', '2026-03-01', '2026-03-29')).toEqual({ before: 1 });
    expect(alignOn('2026-03-30', '2026-03-01', '2026-03-29')).toEqual({ before: 1 }); // past the most likely day: still the run-up
    expect(alignOn('2026-03-28', '2026-03-01', undefined)).toEqual({ day: 28 });
  });

  it('noteAlign: in progress by cycle day, predicted by days before once the period is a week away, off with the switch', () => {
    const p = { nextPeriod: { point: '2026-03-29' } } as never;
    expect(noteAlign(true, 'inProgress', '2026-03-02', 2, p)).toEqual({ day: 2 });
    expect(noteAlign(true, 'predicted', '2026-03-26', 26, p)).toEqual({ before: 3 });
    expect(noteAlign(true, 'predicted', '2026-03-10', 10, p)).toEqual({ day: 10 });
    expect(noteAlign(false, 'predicted', '2026-03-26', 26, p)).toBeUndefined();
    expect(noteAlign(true, 'late', '2026-03-26', 26, p)).toBeUndefined();
  });
});

describe('upcomingSymptomRuns (D-164)', () => {
  const S = { lifeStates: [], recencyLambda: 1, window: 12 };
  const starts: ISODate[] = ['2026-10-01'];
  for (let i = 0; i < 6; i++) starts.unshift(addDays(starts[0] as ISODate, -28));
  const logs = starts.slice(1).flatMap((s) => [log(addDays(s, -2), 'cramps'), log(addDays(s, -1), 'cramps', 'pms')]);
  const h: History = { cycles: starts.map((s, i) => ({ id: `c${i}`, start: s, quality: 'valid' as const })), temperatures: [], lh: [], mucus: [], cervix: [], logs };
  const recs = cycles(starts[0] as ISODate, Array(6).fill(28)).concat([{ id: 'open', start: '2026-10-01', quality: 'valid' } as CycleRecord]);

  it('finds the run of days before the most likely next start, with the codes of its first day', () => {
    const p = predict(h, S, '2026-10-10');
    const runs = upcomingSymptomRuns(recs, logs, p, '2026-10-10');
    expect(runs).toHaveLength(1);
    expect(runs[0]?.codes).toContain('cramps');
    expect(runs[0]?.hi).toBe(addDays(p.nextPeriod?.point as ISODate, -1));
  });

  it('nothing when estimates are paused, without a next period, or once the period is late', () => {
    expect(upcomingSymptomRuns(recs, logs, predict(h, { ...S, lifeStates: [{ kind: 'pregnant', since: '2026-10-01' }] }, '2026-10-10'), '2026-10-10')).toEqual([]);
    expect(upcomingSymptomRuns(recs, logs, undefined, '2026-10-10')).toEqual([]);
    const late = addDays((predict(h, S, '2026-10-10').nextPeriod?.i80.hi) as ISODate, 2);
    expect(upcomingSymptomRuns(recs, logs, predict(h, S, late), late)).toEqual([]);
  });
});
