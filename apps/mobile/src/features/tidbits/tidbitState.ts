// What Today's card remembers (P8-55): the ids shown in this round, today's pick, and the day she hid it. A setting, like the other small flags.
import type { ISODate } from '@sanguine/engine';
import type { Database } from '@/data/database';
import { getSetting, setSetting } from '@/data/settings';
import { eligibleTidbits, type PickInput, pickTidbit } from './pickTidbit';
import type { Tidbit } from './tidbits';

export interface TidbitState { seen: string[]; day?: ISODate; shown?: string; hiddenOn?: ISODate }
export const TIDBIT_SETTING = 'tidbits';
export const EMPTY_STATE: TidbitState = { seen: [] };

/** A store that cannot be read gives the empty state: a tidbit must never break the screen it sits on. */
export async function loadTidbitState(db: Database): Promise<TidbitState> {
  const s = await getSetting<Partial<TidbitState>>(db, TIDBIT_SETTING, {}).catch((): Partial<TidbitState> => ({}));
  return { seen: Array.isArray(s.seen) ? s.seen : [], ...(s.day ? { day: s.day } : {}), ...(s.shown ? { shown: s.shown } : {}), ...(s.hiddenOn ? { hiddenOn: s.hiddenOn } : {}) };
}
export const saveTidbitState = (db: Database, s: TidbitState): Promise<void> => setSetting(db, TIDBIT_SETTING, s);

/** Today's tidbit: the one already picked for this date while it is still eligible (stable through the day), else a new pick that joins `seen`.
 *  The state comes back as the same object when nothing changed. */
export function resolveToday(state: TidbitState, i: Omit<PickInput, 'seen'>): { tidbit: Tidbit | undefined; state: TidbitState } {
  const eligible = eligibleTidbits(i);
  if (state.day === i.date && state.shown) {
    const kept = eligible.find((t) => t.id === state.shown);
    if (kept) return { tidbit: kept, state };
  }
  const tidbit = pickTidbit({ ...i, seen: state.seen });
  if (!tidbit) return { tidbit: undefined, state };
  const roundOver = eligible.every((t) => state.seen.includes(t.id));
  const { hiddenOn, ...rest } = state;
  return { tidbit, state: { ...rest, seen: roundOver ? [tidbit.id] : [...state.seen, tidbit.id], day: i.date, shown: tidbit.id, ...(hiddenOn === i.date ? { hiddenOn } : {}) } };
}
