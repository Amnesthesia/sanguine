import type { CycleRecord, DailyLog } from '@sanguine/engine';
import { describe, expect, it } from 'vitest';
import { addDays } from '@sanguine/engine';
import { MAX_STACK_DAYS, stackModel, stackSymptomOptions, topSymptoms } from './stackModel';

const cyc = (id: string, start: string, length: number | undefined, extra: Partial<CycleRecord> & { endUnknown?: boolean } = {}) =>
  ({ id, start, quality: 'valid', ...(length ? { length, nextStart: addDays(start, length) } : {}), ...extra }) as CycleRecord & { endUnknown?: boolean };
const flow = (date: string, f: DailyLog['flow'] = 'medium'): DailyLog => ({ date, flow: f });
const sym = (date: string, ...codes: string[]): DailyLog => ({ date, symptoms: codes.map((code) => ({ code, intensity: 1 as const })) });
const today = '2026-06-10';
const cycles = [cyc('a', '2026-03-01', 28), cyc('b', '2026-03-29', 30), cyc('c', '2026-04-28', undefined)];

describe('stackModel', () => {
  it('lists newest first, sets the axis to the longest cycle shown and ends the rows by their own length', () => {
    const m = stackModel(cycles, [], { align: 'start', symptoms: [], today });
    expect(m.rows.map((r) => r.id)).toEqual(['c', 'b', 'a']);
    expect(m.axisDays).toBe(44); // the open cycle: 2026-04-28 to 2026-06-10 is day 44
    expect(m.rows.find((r) => r.id === 'a')).toMatchObject({ shownDays: 28, hiddenDays: 0, current: false, setAside: false });
    expect(m.rows.find((r) => r.id === 'c')).toMatchObject({ shownDays: 44, current: true, length: undefined });
  });

  describe('by start', () => {
    it('puts day 1 at column 0 and draws logged period days, spotting and symptoms by cycle day', () => {
      const logs = [flow('2026-03-01'), flow('2026-03-02', 'heavy'), flow('2026-03-03', 'spotting'), sym('2026-03-27', 'headache', 'cramps'), sym('2026-03-28', 'headache')];
      const m = stackModel([cyc('a', '2026-03-01', 28)], logs, { align: 'start', symptoms: ['headache'], today });
      const r = m.rows[0];
      expect(r?.period).toEqual([0, 1]);
      expect(r?.spotting).toEqual([2]);
      expect(r?.symptoms).toEqual([{ code: 'headache', slot: 0, cols: [26, 27] }]);
      expect(r?.symptomDays).toEqual({ headache: [27, 28] });
      expect(r?.bleedDays).toBe(2);
    });
    it('fills start to end when the end is known and the logs have gaps', () => {
      const m = stackModel([cyc('a', '2026-03-01', 28, { end: '2026-03-05' })], [flow('2026-03-01'), flow('2026-03-02')], { align: 'start', symptoms: [], today });
      expect(m.rows[0]?.period).toEqual([0, 1, 2, 3, 4]);
    });
    it('draws only the logged day when the end is unknown (D-167)', () => {
      const m = stackModel([cyc('a', '2026-03-01', 28, { end: '2026-03-05', endUnknown: true })], [flow('2026-03-01')], { align: 'start', symptoms: [], today });
      expect(m.rows[0]?.period).toEqual([0]);
      expect(m.rows[0]?.bleedDays).toBe(1);
    });
    it('does not count a bleed that is not a period', () => {
      const m = stackModel([cyc('a', '2026-03-01', 28)], [flow('2026-03-10'), { date: '2026-03-11', flow: 'light', flowKind: 'withdrawal_bleed' }], { align: 'start', symptoms: [], today });
      expect(m.rows[0]?.period).toEqual([9]); // only the period one
    });
  });

  describe('by next period', () => {
    it('lines the last day of every cycle up at the right edge', () => {
      const logs = [sym('2026-03-27', 'headache'), sym('2026-04-26', 'headache'), flow('2026-03-01')];
      const m = stackModel(cycles.slice(0, 2), logs, { align: 'next', symptoms: ['headache'], today });
      expect(m.axisDays).toBe(30);
      const a = m.rows.find((r) => r.id === 'a');
      const b = m.rows.find((r) => r.id === 'b');
      // a is 28 days: it starts at column 2; its day 27 (offset 26) is column 28; b's offset 28 is column 28 too
      expect(a?.startCol).toBe(2);
      expect(a?.period).toEqual([2]);
      expect(a?.symptoms[0]?.cols).toEqual([28]);
      expect(b?.startCol).toBe(0);
      expect(b?.symptoms[0]?.cols).toEqual([28]);
    });
    it('leaves out the open cycle, which has no next period yet', () => {
      const m = stackModel(cycles, [], { align: 'next', symptoms: [], today });
      expect(m.rows.map((r) => r.id)).toEqual(['b', 'a']);
    });
  });

  describe('long cycles', () => {
    const long = cyc('l', '2026-01-01', 75);
    it('caps at 60 days with a +N marker at the end by start', () => {
      const m = stackModel([long], [flow('2026-01-01'), sym('2026-03-10', 'headache')], { align: 'start', symptoms: ['headache'], today });
      expect(m.axisDays).toBe(MAX_STACK_DAYS);
      expect(m.rows[0]).toMatchObject({ shownDays: 60, hiddenDays: 15, hiddenSide: 'end', length: 75 });
      expect(m.rows[0]?.symptoms[0]?.cols).toEqual([]); // day 70 is past the cap...
      expect(m.rows[0]?.symptomDays).toEqual({ headache: [69] }); // ...but the spoken summary still has it
    });
    it('shows the last 60 days before the next period, with the marker at the start', () => {
      const m = stackModel([long], [flow('2026-01-01'), sym('2026-03-10', 'headache')], { align: 'next', symptoms: ['headache'], today });
      expect(m.rows[0]).toMatchObject({ shownDays: 60, hiddenDays: 15, hiddenSide: 'start' });
      expect(m.rows[0]?.period).toEqual([]); // the bleed is in the hidden part
      expect(m.rows[0]?.symptoms[0]?.cols).toEqual([53]); // offset 68 of 75, window 15..74
    });
  });

  it('fades set-aside cycles and keeps their quality word; the open cycle is not set aside', () => {
    const m = stackModel([cyc('a', '2026-03-01', 28, { quality: 'user_excluded' }), cyc('b', '2026-03-29', 120, { quality: 'suspect_skip' }), cyc('c', '2026-07-27', undefined)], [], { align: 'start', symptoms: [], today: '2026-08-01' });
    expect(m.rows.map((r) => [r.id, r.setAside, r.quality])).toEqual([['c', false, 'valid'], ['b', true, 'suspect_skip'], ['a', true, 'user_excluded']]);
  });

  it('has no symptom marks when none are chosen or none are logged', () => {
    const m = stackModel(cycles, [flow('2026-03-01')], { align: 'start', symptoms: [], today });
    expect(m.rows.every((r) => r.symptoms.length === 0 && Object.keys(r.symptomDays).length === 0)).toBe(true);
    const n = stackModel(cycles, [flow('2026-03-01')], { align: 'start', symptoms: ['headache'], today });
    expect(n.rows.every((r) => r.symptoms.every((s) => s.cols.length === 0))).toBe(true);
  });

  it('draws at most three symptoms and gives each its own slot', () => {
    const m = stackModel([cyc('a', '2026-03-01', 28)], [sym('2026-03-02', 'a', 'b', 'c', 'd')], { align: 'start', symptoms: ['a', 'b', 'c', 'd'], today });
    expect(m.rows[0]?.symptoms.map((s) => [s.code, s.slot])).toEqual([['a', 0], ['b', 1], ['c', 2]]);
  });

  it('adds an energy line only for the days she rated', () => {
    const m = stackModel([cyc('a', '2026-03-01', 28)], [], { align: 'start', symptoms: [], today, energy: [{ day: '2026-03-03', level: 2 }, { day: '2026-03-04', level: 4 }, { day: '2026-05-01', level: 5 }] });
    expect(m.rows[0]?.energy).toEqual([{ col: 2, level: 2 }, { col: 3, level: 4 }]);
    expect(m.hasEnergy).toBe(true);
    expect(stackModel(cycles, [], { align: 'start', symptoms: [], today }).hasEnergy).toBe(false);
  });

  it('builds 80 cycles in one pass', () => {
    const many: Array<ReturnType<typeof cyc>> = [];
    const logs: DailyLog[] = [];
    let d = '2020-01-01';
    for (let i = 0; i < 80; i++) {
      many.push(cyc(`c${i}`, d, 28 + (i % 9)));
      for (let k = 0; k < 28; k++) logs.push(k < 5 ? flow(addDays(d, k)) : sym(addDays(d, k), 'headache', 'cramps', 'mood'));
      d = addDays(d, 28 + (i % 9));
    }
    const t0 = Date.now();
    const m = stackModel(many, logs, { align: 'next', symptoms: topSymptoms(logs), today: d });
    expect(Date.now() - t0).toBeLessThan(2000); // loose: the point is no per-row rescans of the logs
    expect(m.rows).toHaveLength(80);
    expect(m.rows.every((r) => r.period.length === 5)).toBe(true);
  });
});

describe('topSymptoms and stackSymptomOptions', () => {
  const logs = [sym('2026-03-01', 'b', 'a'), sym('2026-03-02', 'b', 'c'), sym('2026-03-03', 'b', 'a', 'd'), sym('2026-03-04', 'a')];
  it('defaults to the three most logged, ties by code', () => {
    expect(topSymptoms(logs)).toEqual(['a', 'b', 'c']);
    expect(topSymptoms([])).toEqual([]);
  });
  it('lists every logged symptom, most logged first, up to 12', () => {
    expect(stackSymptomOptions(logs)).toEqual(['a', 'b', 'c', 'd']);
  });
});
