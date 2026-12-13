// Year in review entry points (P8-59): the Today card, 1 December to 31 January, hidden per year once she taps Not now; and the permanent entry in Insights.
// Both open `/year/<year>`. The year and the season come from the app's clock (`today` in the store), never from here.
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { type LedgerRow, ledgerRows } from '@/data/ledger';
import { effectivePrefs } from '@/data/prefs';
import { getSetting, setSetting } from '@/data/settings';
import { energyDays } from '@/features/logging/actions';
import { useApp } from '@/state/app';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { haptic } from '@/ui/haptics';
import { Text } from '@/ui/Text';
import { analyzeCycles } from '@sanguine/engine';
import { inSeason, reviewYear, yearModel } from './yearModel';

export const YEAR_DISMISSED = 'yearReviewDismissed';
/** Dev only: the seed route sets this so a flow can reach the card outside December and January. */
export const YEAR_FORCE = 'yearReviewForce';

/** The model for a year, from the store; undefined until the data has loaded. */
export function useYearModel(year: number) {
  const { history, settings, prefs, profile, today, db, version } = useApp();
  const [ledger, setLedger] = useState<LedgerRow[] | undefined>();
  const [energy, setEnergy] = useState<Array<{ day: string; level: number }> | undefined>();
  // biome-ignore lint/correctness/useExhaustiveDependencies: `version` re-reads after every write
  useEffect(() => { if (db) { void ledgerRows(db).then(setLedger); void energyDays(db).then(setEnergy); } }, [db, version]);
  const teen = effectivePrefs(prefs, profile, today).teen;
  return useMemo(() => {
    if (!history || !settings || !ledger || !energy) return undefined;
    const cycles = analyzeCycles(history, settings).map((c) => c.record);
    return yearModel(year, { cycles, logs: history.logs, energy, lifeStates: settings.lifeStates }, ledger, { teen });
  }, [year, history, settings, ledger, energy, teen]);
}

/** Today: "Your 2026 in Sanguine", in season, until she hides it for that year. */
export function YearCard() {
  const { t } = useTranslation();
  const router = useRouter();
  const { db, today } = useApp();
  const year = reviewYear(today);
  const [hidden, setHidden] = useState<boolean | undefined>();
  const [forced, setForced] = useState(false);
  useEffect(() => {
    if (!db) return;
    void getSetting<number[]>(db, YEAR_DISMISSED, []).then((d) => setHidden(d.includes(year)));
    if (typeof __DEV__ !== 'undefined' && __DEV__) void getSetting<boolean>(db, YEAR_FORCE, false).then(setForced);
  }, [db, year]);
  const model = useYearModel(year);
  const dismiss = useCallback(async () => {
    if (!db) return;
    haptic('select');
    setHidden(true);
    await setSetting(db, YEAR_DISMISSED, [...new Set([...(await getSetting<number[]>(db, YEAR_DISMISSED, [])), year])]);
  }, [db, year]);
  if (hidden !== false || (!inSeason(today) && !forced) || !model || model.logged === 0) return null;
  return (
    <Card enter={0} testID="year-card">
      <Text variant="heading" accessibilityRole="header">{t('year.title', { year })}</Text>
      <Text variant="bodySmall">{t('year.cardBody')}</Text>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
        <Button testID="year-open" kind="secondary" label={t('year.open', { year })} accessibilityLabel={t('year.openA11y', { year })} onPress={() => router.push({ pathname: '/year/[year]', params: { year: String(year) } })} />
        <Button testID="year-dismiss" kind="text" label={t('year.dismiss')} accessibilityLabel={t('year.dismissA11y', { year })} onPress={() => void dismiss()} />
      </View>
    </Card>
  );
}

/** Insights: the permanent way in. Outside the season it opens the year so far. */
export function YearEntry() {
  const { t } = useTranslation();
  const router = useRouter();
  const { today } = useApp();
  const year = reviewYear(today);
  return (
    <Card testID="year-entry">
      <Text variant="heading" accessibilityRole="header">{t('year.title', { year })}</Text>
      <Text variant="bodySmall" color="textSecondary">{t('year.entryBody')}</Text>
      <Button testID="year-entry-open" kind="secondary" label={t('year.open', { year })} accessibilityLabel={t('year.openA11y', { year })} onPress={() => router.push({ pathname: '/year/[year]', params: { year: String(year) } })} />
    </Card>
  );
}
