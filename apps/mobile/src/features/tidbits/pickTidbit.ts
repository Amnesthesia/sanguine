// Which tidbit to show (P8-55). Pure and deterministic: a hash of the date (and an optional salt per screen), never randomness, so the same day gives the same
// tidbit. Teen mode keeps teen-safe ones; a life state in a tidbit's `hideIn` drops it; ones matching the phase come first; none repeats until all eligible
// ones have been seen.
import type { ISODate } from '@sanguine/engine';
import type { GuidePhase } from '@/features/guidance/guidance';
import { TIDBITS, type Tidbit } from './tidbits';

export interface PickInput {
  date: ISODate;
  phase?: GuidePhase | undefined;
  teen: boolean;
  /** The life-state kinds in force (a single kind is fine). */
  lifeState?: string | readonly string[] | undefined;
  /** Ids already shown in this round. */
  seen: readonly string[];
  /** Another number for another screen on the same day, so a wait screen does not repeat Today's card. */
  salt?: string;
  pool?: readonly Tidbit[];
}

/** FNV-1a, 32 bit. */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}

/** The tidbits that may be shown to her at all, in the file's order. */
export function eligibleTidbits(i: Pick<PickInput, 'teen' | 'lifeState' | 'pool'>): Tidbit[] {
  const states = typeof i.lifeState === 'string' ? [i.lifeState] : [...(i.lifeState ?? [])];
  return (i.pool ?? TIDBITS).filter((t) => (!i.teen || t.teenSafe) && !t.hideIn?.some((k) => states.includes(k)));
}

export function pickTidbit(i: PickInput): Tidbit | undefined {
  const all = eligibleTidbits(i);
  const fresh = all.filter((t) => !i.seen.includes(t.id));
  const round = fresh.length > 0 ? fresh : all; // all seen: a new round
  const fits = i.phase ? round.filter((t) => t.phases?.includes(i.phase as GuidePhase)) : [];
  const from = fits.length > 0 ? fits : round;
  if (from.length === 0) return undefined;
  return from[hashString(`${i.date}|${i.salt ?? ''}`) % from.length];
}
