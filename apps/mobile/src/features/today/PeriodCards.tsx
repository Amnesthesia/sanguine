// Today's period check-ins (P8-46 b and c, P8-48): "Still bleeding?", "Fill in the rest?" and "Has your period started?". Each asks; a flow is written
// only by her tap on a level (never pre-selected), and every write has the toast's Undo (D-113).
import type { CycleRecord, EngineSettings, History, ISODate, Prediction } from '@sanguine/engine';
import { addDays, diffDays } from '@sanguine/engine';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, View } from 'react-native';
import type { FlowLevel } from '@/data/events';
import { getSetting, setSetting } from '@/data/settings';
import { type PeriodContext, periodContext, setFlow } from '@/features/logging/actions';
import { undoRemoval } from '@/features/logging/removeEntry';
import { usualFlow } from '@/features/logging/usualFlow';
import { useApp } from '@/state/app';
import { useTheme } from '@/theme';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { formatDay, formatRange } from '@/ui/format';
import { Text } from '@/ui/Text';
import { haptic } from '@/ui/haptics';
import { PressScale } from '@/ui/motion';
import { showToast } from '@/ui/Toast';
import { catchUpQuestion } from './catchUp';
import { periodStartCard, stillBleedingCard } from './periodCheck';

export const CATCH_UP_ANSWERED = 'catchUpAnswered';
export const PERIOD_START_NOT_YET = 'periodStartNotYet';
type Level = Exclude<FlowLevel, 'none'>;
const LEVELS: Level[] = ['spotting', 'light', 'medium', 'heavy'];

/** The flow buttons, none selected. `usual` gets a small caption; `onStop` adds a Stopped button. */
export function FlowButtons({ usual, onPick, onStop, testIDPrefix }: { usual: Level | undefined; onPick: (l: Level) => void; onStop?: () => void; testIDPrefix: string }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const chip = { flexGrow: 1, flexBasis: '30%', minWidth: 64, borderRadius: 16, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: t.chipBg } as const;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {LEVELS.map((l) => {
        const flow = tr(`log.flowLevels.${l}`);
        return (
          <PressScale key={l} testID={`${testIDPrefix}-${l}`} accessibilityRole="button" accessibilityLabel={usual === l ? tr('today.checkIn.usualA11y', { flow }) : flow} onPress={() => { haptic('select'); onPick(l); }} style={{ ...chip, minHeight: 56 }}>
            <Text variant="bodySmall" style={{ fontWeight: '600' }}>{flow}</Text>
            {usual === l ? <Text variant="caption" color="textSecondary" testID={`${testIDPrefix}-usual`}>{tr('today.checkIn.usual')}</Text> : null}
          </PressScale>
        );
      })}
      {onStop ? (
        <PressScale testID={`${testIDPrefix}-stopped`} accessibilityRole="button" accessibilityLabel={tr('today.checkIn.stoppedA11y')} onPress={() => { haptic('select'); onStop(); }} style={{ ...chip, minHeight: 56 }}>
          <Text variant="bodySmall" style={{ fontWeight: '600' }}>{tr('today.checkIn.stopped')}</Text>
        </PressScale>
      ) : null}
    </View>
  );
}

/** Writes one day's flow after her tap: asks "same period?" when the day lies 3 to 7 days from another period (§5.4, D-052), then shows the toast with Undo. */
function useLogFlow(onSaved: () => void | Promise<void>) {
  const { t: tr } = useTranslation();
  const { db, store, refresh } = useApp();
  return useCallback(async (day: ISODate, level: FlowLevel, message: string) => {
    if (!db || !store) return;
    const write = async (answer: { splitAt?: string; mergeAt?: string; askedOn?: string } = {}) => {
      const written = await setFlow(store, day, level, { kind: 'period', ...answer });
      haptic('success');
      await refresh();
      await onSaved();
      showToast(message, { label: tr('common.undo'), onPress: () => void undoRemoval(store, written).then(refresh).then(onSaved) });
    };
    const ctx: Partial<PeriodContext> = level === 'none' || level === 'spotting' ? {} : await periodContext(db, day);
    const joins = ctx.joins;
    if (joins) {
      const later = ctx.startsNew ? joins : day;
      Alert.alert(tr('day.joinPrompt', { date: formatDay(joins) }), undefined, [
        { text: tr('day.samePeriod'), onPress: () => void write({ mergeAt: later, askedOn: day }) },
        { text: tr('day.newPeriod'), onPress: () => void write({ splitAt: later, askedOn: day }) },
        { text: tr('common.cancel'), style: 'cancel' },
      ]);
      return;
    }
    await write();
  }, [db, store, refresh, onSaved, tr]);
}

export function PeriodCheckCards({ prediction, history, settings, records, today, todayFlow, onSaved }: {
  prediction: Prediction | undefined; history: History | undefined; settings: EngineSettings | undefined; records: CycleRecord[]; today: ISODate; todayFlow: string | undefined; onSaved: () => void | Promise<void>;
}) {
  const { t: tr } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ start?: string }>();
  const { db, version } = useApp();
  const logFlow = useLogFlow(onSaved);
  const [answered, setAnswered] = useState<string[]>([]);
  const [notYetOn, setNotYetOn] = useState<ISODate | undefined>();
  // biome-ignore lint/correctness/useExhaustiveDependencies: `version` re-reads the answers after every write
  useEffect(() => {
    if (!db) return;
    void getSetting<string[]>(db, CATCH_UP_ANSWERED, []).then(setAnswered);
    void getSetting<ISODate | undefined>(db, PERIOD_START_NOT_YET, undefined).then(setNotYetOn);
  }, [db, version]);
  const [startDay, setStartDay] = useState<'today' | 'yesterday' | undefined>(params.start === 'today' ? 'today' : undefined);
  useEffect(() => { if (params.start === 'today') setStartDay('today'); }, [params.start]);

  const open = history?.cycles.at(-1);
  const base = { prediction, open, logs: history?.logs ?? [], today, todayFlow };
  const still = stillBleedingCard(base);
  const start = periodStartCard({ ...base, notYetOn, forced: params.start === 'today' });
  const catchUp = useMemo(() => (still || !history ? undefined : catchUpQuestion({ records, logs: history.logs, today, answered, paused: Boolean(prediction?.suspended) })), [still, history, records, today, answered, prediction]);
  const usualAt = (day: number, excludeStart?: ISODate) => (history ? usualFlow(day, history, { ...(settings ? { settings } : {}), ...(excludeStart ? { excludeStart } : {}) }) : undefined);
  const flowWord = (l: string) => tr(`log.flowLevels.${l}`).toLocaleLowerCase();

  if (still && open) {
    const usual = usualAt(still.day, open.start);
    return (
      <Card testID="check-in-card" enter={0}>
        <Text variant="heading" accessibilityRole="header">{tr('today.checkIn.title', { day: still.day })}</Text>
        <FlowButtons
          testIDPrefix="check-in" usual={usual}
          onPick={(l) => void logFlow(today, l, tr('today.checkIn.logged', { flow: flowWord(l) }))}
          onStop={() => void logFlow(today, 'none', tr('today.checkIn.loggedStopped'))} />
        {still.yesterdayOpen ? <Button testID="check-in-yesterday" kind="text" label={tr('today.checkIn.yesterday')} accessibilityLabel={tr('today.checkIn.yesterdayA11y')} onPress={() => router.push({ pathname: '/catch-up', params: { to: addDays(today, -1) } })} /> : null}
      </Card>
    );
  }
  if (catchUp) {
    return (
      <Card testID="catch-up-card" enter={0}>
        <Text variant="heading" accessibilityRole="header">{tr('today.catchUp.title')}</Text>
        <Text variant="bodySmall">
          {catchUp.hasHistory
            ? tr('today.catchUp.body', { n: catchUp.usualDays, range: formatRange(catchUp.from, catchUp.to) })
            : tr('today.catchUp.bodyFew', { count: loggedOf(catchUp), n: loggedOf(catchUp), range: formatRange(catchUp.from, catchUp.to) })}
        </Text>
        <Button testID="catch-up-review" kind="secondary" label={tr('today.catchUp.review')} onPress={() => router.push('/catch-up')} />
        <Button testID="catch-up-not-now" kind="text" label={tr('today.catchUp.notNow')} onPress={() => { if (db) void setSetting(db, CATCH_UP_ANSWERED, [...answered, catchUp.cycleId]).then(() => setAnswered((a) => [...a, catchUp.cycleId])); }} />
      </Card>
    );
  }
  if (start) {
    const day = startDay === 'yesterday' ? addDays(today, -1) : today;
    const chip = (key: 'today' | 'yesterday') => (
      <Button key={key} testID={`start-${key}`} kind="secondary" label={tr(`today.periodStart.${key}`)} aria-checked={startDay === key} onPress={() => setStartDay(key)} style={{ flex: 1, ...(startDay === key ? { borderWidth: 2 } : null) }} />
    );
    return (
      <Card testID="period-start-card" enter={0}>
        <Text variant="heading" accessibilityRole="header">{tr('today.periodStart.title')}</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {chip('today')}
          {chip('yesterday')}
          <Button testID="start-not-yet" kind="secondary" label={tr('today.periodStart.notYet')} style={{ flex: 1 }} onPress={() => { setStartDay(undefined); if (db) void setSetting(db, PERIOD_START_NOT_YET, today).then(() => setNotYetOn(today)); }} />
        </View>
        {startDay ? (<>
          <Text variant="bodySmall" color="textSecondary">{tr(startDay === 'today' ? 'today.periodStart.flowToday' : 'today.periodStart.flowYesterday')}</Text>
          <FlowButtons testIDPrefix="start-flow" usual={usualAt(1)} onPick={(l) => { setStartDay(undefined); void logFlow(day, l, tr('today.periodStart.logged', { date: formatDay(day) })); }} />
        </>) : null}
      </Card>
    );
  }
  return null;
}
const loggedOf = (c: { lastLogged: ISODate; start: ISODate }) => diffDays(c.lastLogged, c.start) + 1;
