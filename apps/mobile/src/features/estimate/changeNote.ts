// After each recompute (state/app.ts `refresh`): says what moved and why (P8-47). A change she made herself shows as a toast with Undo, merged into
// the write's own toast; one that arrived while she was not looking (a Health sync, an import, the other phone's copy) is only stored, and Today
// shows "Changed {date}: {reason}" for a week. Nothing is logged for her: Undo retracts the events her own tap wrote.
import type { ISODate } from '@sanguine/engine';
import i18n from '@/i18n';
import type { Database } from '@/data/database';
import { getSetting, setSetting } from '@/data/settings';
import type { EventStore } from '@/data/store';
import { formatRange } from '@/ui/format';
import { showChangeToast } from '@/ui/Toast';
import { type EstimateChange, type EstimateSnapshot, explainChange } from './explainChange';

export const ESTIMATE_CHANGE = 'estimateChange';
/** How long Today keeps the "Changed {date}" line (days). */
export const CHANGE_LINE_DAYS = 7;
export type StoredChange = EstimateChange & { at: ISODate };

const cap = (s: string) => s.charAt(0).toLocaleUpperCase(i18n.language) + s.slice(1);

/** The reason as a lower-case clause ("a cycle closed at 31 days"). */
export function reasonText(r: EstimateChange['reason']): string {
  switch (r.code) {
    case 'cycleClosed': return i18n.t('estimateChange.reason.cycleClosed', { days: r.days });
    case 'narrowed': return i18n.t('estimateChange.reason.narrowed', { from: r.from, to: r.to });
    case 'setAside': return i18n.t('estimateChange.reason.setAside', { quality: i18n.t(`today.quality.${r.quality}`) });
    case 'lifeState': return i18n.t('estimateChange.reason.lifeState');
    case 'ovulation': return i18n.t(`estimateChange.reason.ovulation_${r.signal}`);
    case 'imported': return i18n.t('estimateChange.reason.imported', { count: r.count });
    case 'fallback': return i18n.t('estimateChange.reason.fallback');
  }
}
/** "Next period now 31 Oct – 4 Nov (was 29 Oct – 2 Nov)." */
export const whatText = (c: EstimateChange): string => i18n.t(`estimateChange.what.${c.what}`, { after: formatRange(c.after.lo, c.after.hi), before: formatRange(c.before.lo, c.before.hi) });
/** The toast: what moved, then why as a sentence. */
export const toastText = (c: EstimateChange): string => `${whatText(c)} ${cap(reasonText(c.reason))}.`;

let seen: number | undefined; // the newest event this module has looked at
let undoing = false;

/** Why it is a function of the event log, not of which screen wrote: an event of this phone's own, entered by hand, is hers; anything else arrived by itself. */
export async function noteEstimateChange(a: { db: Database; store: EventStore; before: EstimateSnapshot | undefined; after: EstimateSnapshot | undefined; today: ISODate; showOvulation: boolean; refresh: () => Promise<void> }): Promise<void> {
  try {
    const { db, store } = a;
    const rows = await db.all<{ id: string; lamport: number; kind: string; provenance: string; device_id: string }>('SELECT id, lamport, kind, provenance, device_id FROM event WHERE lamport > ? ORDER BY lamport', [seen ?? Number.MAX_SAFE_INTEGER]);
    const fresh = seen === undefined ? [] : rows;
    seen = (await db.get<{ m: number | null }>('SELECT MAX(lamport) AS m FROM event'))?.m ?? 0;
    const silent = undoing;
    undoing = false;
    const change = a.before && a.after ? explainChange(a.before, a.after, { showOvulation: a.showOvulation }) : null;
    if (silent || !change) { if (silent) await setSetting(db, ESTIMATE_CHANGE, null); return; }
    await setSetting<StoredChange>(db, ESTIMATE_CHANGE, { ...change, at: a.today });
    const own = await getSetting(db, 'device_id', '');
    // a removal or an Undo (only retractions) has its own toast, or none: the line on Today is enough
    if (fresh.length === 0 || fresh.every((r) => r.kind === 'retract') || !fresh.every((r) => r.provenance === 'manual' && r.device_id === own)) return;
    showChangeToast(toastText(change), {
      label: i18n.t('common.undo'),
      onPress: () => {
        undoing = true;
        void (async () => { for (const r of [...fresh].reverse()) await store.retract(r.id); await a.refresh(); })();
      },
    });
  } catch {
    // an explanation that cannot be worked out must never break a write
  }
}
