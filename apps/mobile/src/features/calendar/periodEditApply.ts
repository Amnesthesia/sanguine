// Done in "Edit period" (P8-52, D-NEW-P8-52): every change of the edit in one `store.batch`, so one Undo (`undoRemoval`) returns all of it.
// Append-only: an added day is a period flow (setFlow); an unpainted day is a no-flow write and the retraction of its period start/end marker, as the
// day sheet's x does (D-113).
import type { ISODate } from '@sanguine/engine';
import type { EventRow, FlowLevel } from '@/data/events';
import { activeEvents } from '@/data/project';
import type { EventStore } from '@/data/store';
import { setFlow } from '@/features/logging/actions';
import type { PeriodEditDiff } from './periodEditDiff';

/** `flowFor`: the flow a new day gets, given its place in the run (her usual flow for that day, else medium). `same`: her answer to the "same period?"
 *  question, if the diff asked one; it is written as the join answer on the later start (D-052). */
export async function applyPeriodEdit(store: EventStore, diff: PeriodEditDiff, flowFor: (periodDay: number) => Exclude<FlowLevel, 'none'>, same?: boolean): Promise<EventRow[]> {
  return store.batch(async () => {
    const written: EventRow[] = [];
    for (const d of diff.remove) {
      written.push(...await setFlow(store, d, 'none', { kind: 'period' }));
      // a marker on the day (an import or a confirmed end) would keep it a period day; a join answer is already retracted by setFlow
      for (const e of activeEvents(await store.events())) {
        if (e.effective_day !== d || (e.kind !== 'period.start' && e.kind !== 'period.end')) continue;
        if (e.kind === 'period.start' && typeof (JSON.parse(e.payload) as { merge?: unknown }).merge === 'boolean') continue;
        written.push(await store.retract(e.id));
      }
    }
    for (const a of diff.add) written.push(...await setFlow(store, a.day, flowFor(a.periodDay), { kind: 'period' }));
    if (same !== undefined) {
      for (const q of diff.asks) written.push(await store.append({ kind: 'period.start', payload: { day: q.later as ISODate, merge: same, asked_on: q.askedOn } }));
    }
    return written;
  });
}
