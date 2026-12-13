// "Why did my estimate change?" (P8-47). Pure: two snapshots of what the engine said and what it was given go in, one plain reason comes out.
// It lives in the app, not the engine: the engine stays unchanged and `predict` stays the only thing that moves an estimate.
import { diffDays, type EngineSettings, type History, type ISODate, type Prediction } from '@sanguine/engine';

export interface Span { point: ISODate; lo: ISODate; hi: ISODate }
export interface EstimateSnapshot {
  /** A fingerprint of everything `predict` was given: equal keys mean only the date moved, which is not a change worth a word. */
  key: string;
  suspended: boolean;
  next?: Span;
  /** The end of the period in progress. */
  end?: Span;
  ovulation?: Span & { basis: string };
  /** Closed cycles, and the length of the last one. */
  closed: number;
  lastClosedLength?: number;
  /** Cycle id to quality, for every cycle the engine set aside. */
  setAside: Record<string, string>;
  lifeKey: string;
}

export type ChangeReason =
  | { code: 'cycleClosed'; days: number }
  | { code: 'narrowed'; from: number; to: number }
  | { code: 'setAside'; quality: string }
  | { code: 'lifeState' }
  | { code: 'ovulation'; signal: 'bbt' | 'lh' | 'other' }
  | { code: 'imported'; count: number }
  | { code: 'fallback' };
export type ChangeWhat = 'next' | 'end' | 'ovulation';
export interface EstimateChange { what: ChangeWhat; before: Span; after: Span; reason: ChangeReason }

/** The most likely day moving by a day, or a range edge by two: the least a person would notice (D-NEW-P8-47). Date-only moves are filtered by `key`. */
const moved = (a: Span, b: Span): boolean => a.point !== b.point || Math.abs(diffDays(b.lo, a.lo)) >= 2 || Math.abs(diffDays(b.hi, a.hi)) >= 2;
export const spanDays = (s: Span): number => diffDays(s.hi, s.lo) + 1;
const BIOMARKER: Record<string, 'bbt' | 'lh' | 'other'> = { bbt: 'bbt', lh: 'lh', mucus: 'other', combined: 'other' };

export function snapshotOf(p: Prediction | undefined, h: History | undefined, s: EngineSettings | undefined): EstimateSnapshot | undefined {
  if (!p || !h || !s) return undefined;
  const starts = h.cycles.map((c) => c.start).sort();
  const span = (x?: { point: ISODate; i80: { lo: ISODate; hi: ISODate } }): Span | undefined => (x ? { point: x.point, lo: x.i80.lo, hi: x.i80.hi } : undefined);
  const next = span(p.nextPeriod);
  const end = span(p.currentBleed);
  const ov = p.ovulation ? { ...(span(p.ovulation) as Span), basis: p.ovulation.basis } : undefined;
  return {
    key: JSON.stringify([h.cycles.map((c) => [c.start, c.end]), h.temperatures.length, h.lh.length, h.mucus.length, h.cervix.length, h.excluded, h.confirmedLong, s.lifeStates, s.usualCycleLength]),
    suspended: !!p.suspended,
    ...(next ? { next } : {}), ...(end ? { end } : {}), ...(ov ? { ovulation: ov } : {}),
    closed: Math.max(0, starts.length - 1),
    ...(starts.length >= 2 ? { lastClosedLength: diffDays(starts.at(-1) as ISODate, starts.at(-2) as ISODate) } : {}),
    setAside: Object.fromEntries(p.cycleQuality.filter((c) => c.quality !== 'valid' && c.quality !== 'life_state').map((c) => [c.cycleId, c.quality])),
    lifeKey: JSON.stringify(s.lifeStates),
  };
}

/** What changed and why, or null when nothing she can see moved. `showOvulation`: the ovulation estimate is on screen (teen mode and the switch decide). */
export function explainChange(before: EstimateSnapshot, after: EstimateSnapshot, o: { showOvulation: boolean }): EstimateChange | null {
  if (before.suspended || after.suspended || before.key === after.key) return null;
  const pick = (): { what: ChangeWhat; a: Span; b: Span } | undefined => {
    if (before.next && after.next && moved(before.next, after.next)) return { what: 'next', a: before.next, b: after.next };
    if (before.end && after.end && moved(before.end, after.end)) return { what: 'end', a: before.end, b: after.end };
    if (o.showOvulation && before.ovulation && after.ovulation && moved(before.ovulation, after.ovulation)) return { what: 'ovulation', a: before.ovulation, b: after.ovulation };
    return undefined;
  };
  const hit = pick();
  if (!hit) return null;
  const out = (reason: ChangeReason): EstimateChange => ({ what: hit.what, before: hit.a, after: hit.b, reason });
  const closedBy = after.closed - before.closed;
  if (closedBy >= 2) return out({ code: 'imported', count: closedBy });
  if (after.lifeKey !== before.lifeKey) return out({ code: 'lifeState' });
  const newlyAside = Object.entries(after.setAside).filter(([id, q]) => before.setAside[id] !== q);
  if (newlyAside.length) return out({ code: 'setAside', quality: (newlyAside.at(-1) as [string, string])[1] });
  if (closedBy === 1 && after.lastClosedLength !== undefined) {
    const from = spanDays(hit.a);
    const to = spanDays(hit.b);
    return hit.what === 'next' && to < from ? out({ code: 'narrowed', from, to }) : out({ code: 'cycleClosed', days: after.lastClosedLength });
  }
  if (hit.what === 'ovulation' && after.ovulation && after.ovulation.basis !== before.ovulation?.basis && BIOMARKER[after.ovulation.basis]) {
    return out({ code: 'ovulation', signal: BIOMARKER[after.ovulation.basis] as 'bbt' | 'lh' | 'other' });
  }
  return out({ code: 'fallback' });
}
