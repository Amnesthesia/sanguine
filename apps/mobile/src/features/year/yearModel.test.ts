// The year in review model (P8-59): a full year, a sparse year, teen, a suspended stretch, unconfirmed ends (D-167), and the season.
import type { CycleRecord, DailyLog } from '@sanguine/engine';
import { addDays } from '@sanguine/engine';
import { describe, expect, it } from 'vitest';
import type { LedgerRow } from '@/data/ledger';
import { inSeason, reviewYear, yearModel, type YearHistory } from './yearModel';

const cyc = (start: string, length: number | undefined, extra: Partial<CycleRecord> = {}): CycleRecord => ({
  id: start, start, ...(length !== undefined ? { length, nextStart: addDays(start, length) } : {}), bleedDays: 5, quality: 'valid', ...extra,
});
/** Twelve 2026 cycles, lengths 26..33 repeating around 29. */
const LENGTHS = [28, 29, 30, 28, 26, 33, 29, 29, 30, 28, 29];
function fullYear(): CycleRecord[] {
  const out: CycleRecord[] = [];
  let s = '2026-01-03';
  for (const l of LENGTHS) { out.push(cyc(s, l)); s = addDays(s, l); }
  out.push(cyc(s, undefined)); // the open one
  return out;
}
const hist = (cycles: CycleRecord[], extra: Partial<YearHistory> = {}): YearHistory => ({ cycles, logs: [], energy: [], lifeStates: [], ...extra });
const NO_LEDGER: LedgerRow[] = [];
const adult = { teen: false };
const kinds = (m: ReturnType<typeof yearModel>) => m.pages.map((p) => p.kind);

describe('yearModel', () => {
  it('a full year: cycles, length, period length', () => {
    const m = yearModel(2026, hist(fullYear()), NO_LEDGER, adult);
    expect(m.logged).toBe(12);
    expect(kinds(m)).toEqual(['cycles', 'length', 'period']);
    expect(m.pages[0]).toEqual({ kind: 'cycles', n: 12 });
    expect(m.pages[1]).toEqual({ kind: 'length', median: 29, min: 26, max: 33, n: 11 });
    expect(m.pages[2]).toEqual({ kind: 'period', median: 5, n: 12 });
  });

  it('counts only cycles that started in the year', () => {
    const cycles = [cyc('2025-12-20', 28), ...fullYear(), cyc('2027-01-02', undefined)];
    expect(yearModel(2026, hist(cycles), NO_LEDGER, adult).logged).toBe(12);
  });

  it('a sparse year (under 3 cycles) is a single page', () => {
    const m = yearModel(2026, hist([cyc('2026-03-01', 28), cyc('2026-03-29', undefined)]), NO_LEDGER, adult);
    expect(m.pages).toEqual([{ kind: 'cycles', n: 2 }]);
    expect(yearModel(2026, hist([]), NO_LEDGER, adult).pages).toEqual([]);
  });

  it('leaves unconfirmed period ends out of period length (D-167)', () => {
    const cycles = fullYear().map((c, i) => (i % 2 === 0 ? { ...c, bleedDays: undefined, endUnknown: true } : { ...c, bleedDays: 4 }));
    const p = yearModel(2026, hist(cycles), NO_LEDGER, adult).pages.find((x) => x.kind === 'period');
    expect(p).toEqual({ kind: 'period', median: 4, n: 6 });
    const none = fullYear().map((c) => ({ ...c, bleedDays: undefined, endUnknown: true }));
    expect(kinds(yearModel(2026, hist(none), NO_LEDGER, adult))).toEqual(['cycles', 'length']);
  });

  it('a suspended stretch (life-state cycles) counts for nothing', () => {
    const cycles = fullYear().map((c, i) => (i >= 3 && i <= 8 ? { ...c, quality: 'life_state' as const } : c));
    const m = yearModel(2026, hist(cycles), NO_LEDGER, adult);
    expect(m.logged).toBe(6);
    expect(m.pages[1]).toMatchObject({ kind: 'length', n: 5 }); // closed, valid cycles only
  });

  it('accuracy comes from the ledger rows whose period came in the year', () => {
    const rows: LedgerRow[] = [
      { cycleId: 'a', lo80: '2025-12-01', hi80: '2025-12-05', actual: '2025-12-03', absError: 9, in80: false },
      { cycleId: 'b', lo80: '2026-02-01', hi80: '2026-02-05', actual: '2026-02-03', absError: 1, in80: true },
      { cycleId: 'c', lo80: '2026-03-01', hi80: '2026-03-05', actual: '2026-03-09', absError: 4, in80: false },
      { cycleId: 'd', lo80: '2026-04-01', hi80: '2026-04-05', actual: '2026-04-02', absError: 1, in80: true },
    ];
    const p = yearModel(2026, hist(fullYear()), rows, adult).pages.find((x) => x.kind === 'accuracy');
    expect(p).toEqual({ kind: 'accuracy', hits: 2, total: 3, missDays: '2.0' });
  });

  it('symptoms: her most logged, past tense data, and where in the cycle they clustered', () => {
    const logs: DailyLog[] = [];
    const sym = (date: string, code: string): DailyLog => ({ date, symptoms: [{ code, intensity: 1 }] });
    const cycles = fullYear();
    for (const c of cycles.slice(0, 5)) {
      logs.push(sym(addDays(c.start, 1), 'cramps')); // in the period
      logs.push(sym(addDays(c.start, 24), 'headache')); // second half
    }
    logs.push(sym(addDays(cycles[0]?.start as string, 8), 'headache'), sym(addDays(cycles[1]?.start as string, 20), 'headache'));
    logs.push(sym('2026-02-02', 'libido')); // never named: not on the allow-list (D-087)
    logs.push(sym('2025-12-20', 'cramps')); // another year
    const p = yearModel(2026, hist(cycles, { logs }), NO_LEDGER, adult).pages.find((x) => x.kind === 'symptoms');
    expect(p).toEqual({ kind: 'symptoms', items: [{ code: 'headache', days: 7, part: 'second' }, { code: 'cramps', days: 5, part: 'period' }] });
  });

  it('symptoms with no clear cluster name no part; under 3 days names nothing', () => {
    const logs: DailyLog[] = [];
    const cycles = fullYear();
    for (const [i, d] of [1, 8, 20, 24].entries()) logs.push({ date: addDays(cycles[i]?.start as string, d), symptoms: [{ code: 'bloating', intensity: 1 }] });
    logs.push({ date: addDays(cycles[0]?.start as string, 2), symptoms: [{ code: 'acne', intensity: 1 }] });
    const p = yearModel(2026, hist(cycles, { logs }), NO_LEDGER, adult).pages.find((x) => x.kind === 'symptoms');
    expect(p).toEqual({ kind: 'symptoms', items: [{ code: 'bloating', days: 4 }] });
  });

  it('energy by part of the cycle, when enough is logged', () => {
    const cycles = fullYear();
    const energy: Array<{ day: string; level: number }> = [];
    for (const c of cycles.slice(0, 3)) for (let d = 0; d < 28; d++) if (d !== 14) energy.push({ day: addDays(c.start, d), level: d < 5 ? 2 : d < 14 ? 4 : 3 });
    const p = yearModel(2026, hist(cycles, { energy }), NO_LEDGER, adult).pages.find((x) => x.kind === 'energy');
    expect(p).toMatchObject({ kind: 'energy' });
    const parts = (p as { parts: Array<{ part: string; mean: number }> }).parts;
    expect(parts.map((x) => [x.part, x.mean])).toEqual([['period', 2], ['first', 4], ['second', 3]]);
    expect(kinds(yearModel(2026, hist(cycles, { energy: energy.slice(0, 6) }), NO_LEDGER, adult))).not.toContain('energy');
  });

  it('life-state changes in the year, neutral labels, oldest first', () => {
    const lifeStates: YearHistory['lifeStates'] = [
      { kind: 'hormonal_contraception', method: 'pop', since: '2025-06-01', until: '2026-05-10' },
      { kind: 'perimenopause', since: '2026-02-14' },
      { kind: 'none' },
    ];
    const p = yearModel(2026, hist(fullYear(), { lifeStates }), NO_LEDGER, adult).pages.find((x) => x.kind === 'life');
    expect(p).toEqual({ kind: 'life', items: [{ date: '2026-02-14', change: 'set', state: 'perimenopause' }, { date: '2026-05-10', change: 'ended', state: 'hormonal' }] });
  });

  it('teen mode: no life-state page and nothing about ovulation, the rest as for an adult', () => {
    const lifeStates: YearHistory['lifeStates'] = [{ kind: 'perimenopause', since: '2026-02-14' }];
    const m = yearModel(2026, hist(fullYear(), { lifeStates }), NO_LEDGER, { teen: true });
    expect(kinds(m)).toEqual(['cycles', 'length', 'period']);
    expect(JSON.stringify(m)).not.toMatch(/ovulat|fertil/i);
  });
});

describe('season', () => {
  it('shows 1 Dec to 31 Jan for the year just ending', () => {
    expect(inSeason('2026-11-30')).toBe(false);
    expect(inSeason('2026-12-01')).toBe(true);
    expect(inSeason('2027-01-31')).toBe(true);
    expect(inSeason('2027-02-01')).toBe(false);
    expect(reviewYear('2026-12-13')).toBe(2026);
    expect(reviewYear('2027-01-10')).toBe(2026);
    expect(reviewYear('2026-06-10')).toBe(2026); // the entry in Insights outside the season: the year so far
  });
});
