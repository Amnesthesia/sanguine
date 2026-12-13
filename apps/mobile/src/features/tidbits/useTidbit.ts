// The hooks behind the "Did you know?" card on Today and the tidbit under a wait (P8-55). Both stay empty when she has turned the setting off or the
// language has no tidbits yet (English only until translated: English text inside a German app is worse than none).
import type { ISODate } from '@sanguine/engine';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isTeen } from '@/data/prefs';
import type { GuidePhase } from '@/features/guidance/guidance';
import { useApp } from '@/state/app';
import { pickTidbit } from './pickTidbit';
import { EMPTY_STATE, loadTidbitState, resolveToday, saveTidbitState, type TidbitState } from './tidbitState';
import type { Tidbit } from './tidbits';

/** English only, until the file is translated (the locale files carry no tidbits). */
export const useTidbitsAvailable = (): boolean => {
  const { i18n } = useTranslation();
  const { prefs } = useApp();
  return prefs?.didYouKnow !== false && i18n.language.startsWith('en');
};

const activeKinds = (settings: { lifeStates: Array<{ kind: string; until?: ISODate }> } | undefined, today: ISODate): string[] =>
  (settings?.lifeStates ?? []).filter((s) => s.until === undefined || s.until >= today).map((s) => s.kind);

/** Today's card: the day's tidbit (stable through the day, no repeat until all have been seen) and `hide`, which hides it until tomorrow. */
export function useTodayTidbit(phase: GuidePhase | undefined, teen: boolean): { tidbit: Tidbit | undefined; hide: () => void } {
  const { db, today, settings } = useApp();
  const on = useTidbitsAvailable();
  const [st, setSt] = useState<TidbitState | undefined>(db ? undefined : EMPTY_STATE);
  useEffect(() => { if (db && on) void loadTidbitState(db).then(setSt); }, [db, on]);
  const lifeState = useMemo(() => activeKinds(settings, today), [settings, today]);
  const resolved = useMemo(() => (st && on ? resolveToday(st, { date: today, phase, teen, lifeState }) : undefined), [st, on, today, phase, teen, lifeState]);
  useEffect(() => {
    if (!resolved || resolved.state === st) return;
    setSt(resolved.state);
    if (db) void saveTidbitState(db, resolved.state);
  }, [resolved, st, db]);
  const hide = useCallback(() => {
    if (!st) return;
    const next = { ...st, hiddenOn: today };
    setSt(next);
    if (db) void saveTidbitState(db, next);
  }, [st, today, db]);
  const hidden = st?.hiddenOn === today;
  return { tidbit: hidden ? undefined : resolved?.tidbit, hide };
}

/** A tidbit for a wait or an empty screen. Reads what Today has shown but writes nothing; `salt` keeps it from repeating Today's pick.
 *  `teenSafeOnly`: where her age is not known yet (onboarding). */
export function useWaitTidbit(salt: string, teenSafeOnly = false): Tidbit | undefined {
  const { db, today, settings, profile } = useApp();
  const on = useTidbitsAvailable();
  const [seen, setSeen] = useState<string[] | undefined>(db ? undefined : []);
  useEffect(() => { if (db && on) void loadTidbitState(db).then((s) => setSeen(s.seen)); }, [db, on]);
  const teen = teenSafeOnly || isTeen(profile ?? {}, today);
  const lifeState = useMemo(() => activeKinds(settings, today), [settings, today]);
  return useMemo(() => (on && seen ? pickTidbit({ date: today, teen, lifeState, seen, salt }) : undefined), [on, seen, today, teen, lifeState, salt]);
}
