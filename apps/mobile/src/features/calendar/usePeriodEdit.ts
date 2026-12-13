// The "Edit period" mode of the calendar (P8-52, D-NEW-P8-52): the painted days, taps and drags, Done and Cancel. Nothing is written until Done.
import type { ISODate } from '@sanguine/engine';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';
import type { FlowLevel } from '@/data/events';
import { usualFlow } from '@/features/logging/usualFlow';
import { undoRemoval } from '@/features/logging/removeEntry';
import { useApp } from '@/state/app';
import { formatDay } from '@/ui/format';
import { haptic } from '@/ui/haptics';
import { showToast } from '@/ui/Toast';
import { applyPeriodEdit } from './periodEditApply';
import { daysBetween, periodEditDiff } from './periodEditDiff';

export function usePeriodEdit(periodDays: Set<ISODate>, today: ISODate) {
  const { t: tr } = useTranslation();
  const { store, history, settings, refresh } = useApp();
  const [painted, setPainted] = useState<Set<ISODate> | undefined>();
  const live = useRef<Set<ISODate> | undefined>(undefined); // the same set, readable inside a drag's callbacks
  const before = useRef<Set<ISODate>>(new Set()); // the period days when she began: the edit is measured against these, not against a list that moves under it
  const drag = useRef<{ mode: 'paint' | 'erase'; last: ISODate } | undefined>(undefined);
  const set = useCallback((s: Set<ISODate> | undefined) => { live.current = s; setPainted(s); }, []);

  const start = useCallback(() => { before.current = new Set(periodDays); set(new Set(periodDays)); }, [periodDays, set]);
  const cancel = useCallback(() => { drag.current = undefined; set(undefined); }, [set]);
  /** Puts a day in `mode`; a tick for each day that actually changes. Future days are never edited. */
  const put = (day: ISODate, mode: 'paint' | 'erase') => {
    const cur = live.current;
    if (!cur || day > today || cur.has(day) === (mode === 'paint')) return;
    const next = new Set(cur);
    if (mode === 'paint') next.add(day); else next.delete(day);
    haptic('select');
    set(next);
  };
  const toggle = (day: ISODate) => { if (live.current) put(day, live.current.has(day) ? 'erase' : 'paint'); };
  /** A drag begins on a day: it paints, or, from a painted day, unpaints, every day it crosses. */
  const dragStart = (day: ISODate) => {
    if (!live.current || day > today) return;
    drag.current = { mode: live.current.has(day) ? 'erase' : 'paint', last: day };
    put(day, drag.current.mode);
  };
  const dragTo = (day: ISODate) => {
    const d = drag.current;
    if (!d || day === d.last) return;
    for (const x of daysBetween(d.last, day)) if (x !== d.last) put(x, d.mode);
    d.last = day;
  };
  const dragEnd = () => { drag.current = undefined; };

  /** Writes the whole edit in one batch with one Undo; a gap of 3 to 7 days it made between two runs asks "same period?" once first. */
  const done = useCallback(async () => {
    const cur = live.current;
    if (!cur) return;
    const diff = periodEditDiff(before.current, cur, today);
    if (!store || (diff.add.length === 0 && diff.remove.length === 0)) { cancel(); return; }
    const flowFor = (periodDay: number): Exclude<FlowLevel, 'none'> => (history ? usualFlow(periodDay, history, settings ? { settings } : {}) : undefined) ?? 'medium';
    const write = async (same?: boolean) => {
      const written = await applyPeriodEdit(store, diff, flowFor, same);
      haptic('success');
      cancel();
      await refresh();
      showToast(tr('calendar.editPeriod.saved'), { label: tr('common.undo'), onPress: () => void undoRemoval(store, written).then(refresh) });
    };
    const ask = diff.asks[0];
    if (ask) {
      Alert.alert(tr('day.joinPrompt', { date: formatDay(ask.earlier) }), undefined, [
        { text: tr('day.samePeriod'), onPress: () => void write(true) },
        { text: tr('day.newPeriod'), onPress: () => void write(false) },
        { text: tr('common.cancel'), style: 'cancel' },
      ]);
      return;
    }
    await write();
  }, [today, store, history, settings, refresh, tr, cancel]);

  return { painted, editing: painted !== undefined, start, cancel, toggle, dragStart, dragTo, dragEnd, done };
}
