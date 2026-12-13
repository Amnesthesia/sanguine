// Year in review (P8-59, T3-2): what her own logs say about one calendar year. Pure: the year, her history and the ledger come in as arguments, and
// the clock is the caller's (`today`), never read here. Nothing in it reaches the engine, and no page names ovulation, a fertile window or a phase
// of the cycle: the parts are her period, then the two halves of the cycle, so teen mode needs no page of its own (D-NEW-P8-59).
import { type CycleRecord, type DailyLog, diffDays, type EngineSettings, type ISODate, lifeStateStart } from '@sanguine/engine';
import type { LedgerRow } from '@/data/ledger';
import { MIN_ENERGY_DAYS, MIN_PHASE_DAYS } from '@/features/insights/energyModel';
import { NOTE_SYMPTOMS } from '@/features/today/symptomNote';

/** Fewer cycles than this in the year and the review is one page. */
export const MIN_CYCLES = 3;
/** A symptom is named when she logged it on at least this many days of the year (D-087 asks 3 hits). */
export const MIN_SYMPTOM_DAYS = 3;
/** "Mostly" a part of the cycle: at least this share of the days that fall in one (conservative; below it no part is named). */
export const CLUSTER_SHARE = 0.6;
const MAX_SYMPTOMS = 3;
/** Days of a period when the cycle has no logged length, to place a day in its part. */
const DEFAULT_BLEED = 5;
const DEFAULT_HALF = 14;
const OPEN_CYCLE_DAYS = 90;

export type CyclePart = 'period' | 'first' | 'second';
export type LifeStateWord = 'hormonal' | 'postHormonal' | 'pregnant' | 'postpartum' | 'afterLoss' | 'perimenopause' | 'irregular';
export type YearPage =
  | { kind: 'cycles'; n: number }
  | { kind: 'length'; median: number; min: number; max: number; n: number }
  | { kind: 'period'; median: number; n: number }
  | { kind: 'accuracy'; hits: number; total: number; missDays: string }
  | { kind: 'symptoms'; items: Array<{ code: string; days: number; part?: CyclePart }> }
  | { kind: 'energy'; parts: Array<{ part: CyclePart; mean: number; n: number }> }
  | { kind: 'life'; items: Array<{ date: ISODate; change: 'set' | 'ended'; state: LifeStateWord }> };
export interface YearModel { year: number; /** cycles that started in the year, suspended stretches left out */ logged: number; pages: YearPage[] }
export interface YearHistory {
  /** The engine's analysed records (carry nextStart, length, quality, bleedDays, endUnknown). */
  cycles: CycleRecord[];
  logs: DailyLog[];
  energy: Array<{ day: ISODate; level: number }>;
  lifeStates: EngineSettings['lifeStates'];
}

/** The Today card shows from 1 December to 31 January. */
export const inSeason = (today: ISODate): boolean => today.slice(5, 7) === '12' || today.slice(5, 7) === '01';
/** The year the review is about: the year just ending (in January, the one before); outside the season, the year so far. */
export const reviewYear = (today: ISODate): number => Number(today.slice(0, 4)) - (today.slice(5, 7) === '01' ? 1 : 0);

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? (s[m] as number) : Math.round(((s[m - 1] as number) + (s[m] as number)) / 2);
};
const round1 = (x: number) => Math.round(x * 10) / 10;
const inYear = (d: ISODate, year: number) => d.slice(0, 4) === String(year);

const LIFE_WORD = (s: EngineSettings['lifeStates'][number]): LifeStateWord | undefined => {
  switch (s.kind) {
    case 'hormonal_contraception': return 'hormonal';
    case 'post_contraception': return 'postHormonal';
    case 'pregnant': return 'pregnant';
    case 'postpartum': return s.after === 'loss' ? 'afterLoss' : 'postpartum';
    case 'perimenopause': return 'perimenopause';
    case 'known_irregular': return 'irregular';
    default: return undefined;
  }
};

export function yearModel(year: number, history: YearHistory, ledger: LedgerRow[], prefs: { teen: boolean }): YearModel {
  const counted = history.cycles.filter((c) => c.quality !== 'life_state' && inYear(c.start, year));
  const logged = counted.length;
  if (logged === 0) return { year, logged, pages: [] };
  const pages: YearPage[] = [{ kind: 'cycles', n: logged }];
  if (logged < MIN_CYCLES) return { year, logged, pages };

  const lengths = counted.filter((c) => c.quality === 'valid' && c.length !== undefined).map((c) => c.length as number);
  if (lengths.length >= 2) pages.push({ kind: 'length', median: median(lengths), min: Math.min(...lengths), max: Math.max(...lengths), n: lengths.length });

  // D-167: a period whose end nothing confirms has no length and is left out
  const bleeds = counted.filter((c) => !c.endUnknown && c.bleedDays !== undefined).map((c) => c.bleedDays as number);
  if (bleeds.length >= 2) pages.push({ kind: 'period', median: median(bleeds), n: bleeds.length });

  // the ledger scores the 80% period range given on day 1 of each cycle; the same line as Insights > Your accuracy
  const scored = ledger.filter((r) => inYear(r.actual, year));
  if (scored.length) pages.push({ kind: 'accuracy', hits: scored.filter((r) => r.in80).length, total: scored.length, missDays: (scored.reduce((a, r) => a + r.absError, 0) / scored.length).toFixed(1) });

  const sorted = [...history.cycles].filter((c) => c.quality !== 'life_state').sort((a, b) => a.start.localeCompare(b.start));
  const partOf = (d: ISODate): CyclePart | undefined => {
    const c = [...sorted].reverse().find((x) => x.start <= d);
    if (!c || (c.nextStart === undefined ? diffDays(d, c.start) >= OPEN_CYCLE_DAYS : d >= c.nextStart)) return undefined;
    const off = diffDays(d, c.start);
    if (off < (c.bleedDays ?? DEFAULT_BLEED)) return 'period';
    return off < (c.length !== undefined ? c.length / 2 : DEFAULT_HALF) ? 'first' : 'second';
  };

  // symptoms: her own logs, only the codes a pattern may name (D-087, D-164), by distinct days
  const days = new Map<string, Set<ISODate>>();
  for (const l of history.logs) {
    if (!inYear(l.date, year)) continue;
    for (const s of l.symptoms ?? []) if (NOTE_SYMPTOMS.has(s.code)) days.set(s.code, (days.get(s.code) ?? new Set()).add(l.date));
  }
  const items = [...days.entries()].filter(([, d]) => d.size >= MIN_SYMPTOM_DAYS)
    .sort(([a, x], [b, y]) => y.size - x.size || (a < b ? -1 : 1)).slice(0, MAX_SYMPTOMS)
    .map(([code, set]) => {
      const by: Record<CyclePart, number> = { period: 0, first: 0, second: 0 };
      for (const d of set) { const p = partOf(d); if (p) by[p]++; }
      const placed = by.period + by.first + by.second;
      const top = (['period', 'first', 'second'] as const).reduce((a, b) => (by[b] > by[a] ? b : a));
      return { code, days: set.size, ...(placed >= MIN_SYMPTOM_DAYS && by[top] / placed >= CLUSTER_SHARE ? { part: top } : {}) };
    });
  if (items.length) pages.push({ kind: 'symptoms', items });

  // energy: her 1-5 ratings by part of the cycle
  const rated = history.energy.filter((p) => inYear(p.day, year));
  if (rated.length >= MIN_ENERGY_DAYS) {
    const by: Record<CyclePart, number[]> = { period: [], first: [], second: [] };
    for (const p of rated) { const part = partOf(p.day); if (part) by[part].push(p.level); }
    const parts = (['period', 'first', 'second'] as const).filter((k) => by[k].length >= MIN_PHASE_DAYS)
      .map((part) => ({ part, mean: round1(by[part].reduce((a, b) => a + b, 0) / by[part].length), n: by[part].length }));
    if (parts.length >= 2) pages.push({ kind: 'energy', parts });
  }

  // life-state changes, in neutral words; not in teen mode (D-NEW-P8-59)
  if (!prefs.teen) {
    const changes = history.lifeStates.flatMap((s) => {
      const state = LIFE_WORD(s);
      if (!state) return [];
      const out: Array<{ date: ISODate; change: 'set' | 'ended'; state: LifeStateWord }> = [];
      if (inYear(lifeStateStart(s), year)) out.push({ date: lifeStateStart(s), change: 'set', state });
      if (s.until && inYear(s.until, year)) out.push({ date: s.until, change: 'ended', state });
      return out;
    }).sort((a, b) => a.date.localeCompare(b.date));
    if (changes.length) pages.push({ kind: 'life', items: changes });
  }
  return { year, logged, pages };
}
