// The catch-up sheet (P8-46 c): the unlogged days of a period she did not finish logging, each a row she can switch off and give a flow. Opened from Today's
// card, "and yesterday?" or the calendar's "Fill in to here". Nothing is written until Save; Save is one batch with one Undo.
import { addDays, analyzeCycles, diffDays, type ISODate } from '@sanguine/engine';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { FlowLevel } from '@/data/events';
import { getSetting, setSetting } from '@/data/settings';
import { setFlow } from '@/features/logging/actions';
import { undoRemoval } from '@/features/logging/removeEntry';
import { usualFlow } from '@/features/logging/usualFlow';
import { useApp } from '@/state/app';
import { useTheme } from '@/theme';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { formatDay, formatLong, formatRange } from '@/ui/format';
import { GUTTER } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { haptic } from '@/ui/haptics';
import { PressScale } from '@/ui/motion';
import { showToast } from '@/ui/Toast';
import { catchUpDays, catchUpQuestion, toggleCatchUpDay } from './catchUp';
import { CATCH_UP_ANSWERED } from './PeriodCards';

type Level = Exclude<FlowLevel, 'none'>;

export function CatchUpSheet() {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { to } = useLocalSearchParams<{ to?: string }>();
  const { db, store, history, settings, today, refresh } = useApp();
  const records = useMemo(() => (history && settings ? analyzeCycles(history, settings).map((c) => c.record) : []), [history, settings]);
  // opened with a day ("and yesterday?", "Fill in to here"): that day, whatever the trigger says; opened from the card: the question's days
  const plan = useMemo(() => {
    if (!history) return undefined;
    return to ? catchUpDays({ records, logs: history.logs, today, upTo: to as ISODate }) : catchUpQuestion({ records, logs: history.logs, today, answered: [] });
  }, [history, records, today, to]);
  const suggested = useMemo(() => {
    const out: Record<string, Level | undefined> = {};
    if (plan && history) for (const d of plan.days) out[d] = usualFlow(diffDays(d, plan.start) + 1, history, { ...(settings ? { settings } : {}), excludeStart: plan.start });
    return out;
  }, [plan, history, settings]);
  const [chosen, setChosen] = useState<number | undefined>();
  const [levels, setLevels] = useState<Record<string, Level>>({});
  const n = chosen ?? plan?.days.length ?? 0;
  const levelOf = (d: ISODate): Level => levels[d] ?? suggested[d] ?? 'medium' // her usual flow as the suggestion, else medium;

  async function markAnswered(cycleId: string, add: boolean) {
    if (!db) return;
    const cur = await getSetting<string[]>(db, CATCH_UP_ANSWERED, []);
    await setSetting(db, CATCH_UP_ANSWERED, add ? [...cur.filter((x) => x !== cycleId), cycleId] : cur.filter((x) => x !== cycleId));
  }
  async function save() {
    if (!plan || !store || n === 0) return;
    const days = plan.days.slice(0, n);
    const written = await store.batch(async () => {
      const rows = [];
      for (const d of days) rows.push(...await setFlow(store, d, levelOf(d), { kind: 'period' }));
      return rows;
    });
    haptic('success');
    await markAnswered(plan.cycleId, true);
    await refresh();
    router.back();
    showToast(tr('today.catchUp.saved', { range: formatRange(days[0] as ISODate, days.at(-1) as ISODate) }), { label: tr('common.undo'), onPress: () => void undoRemoval(store, written).then(() => markAnswered(plan.cycleId, false)).then(refresh) });
  }
  async function justThatLong() {
    if (!plan || !store) return;
    const row = await store.append({ kind: 'period.end', payload: { day: plan.lastLogged } });
    haptic('success');
    await markAnswered(plan.cycleId, true);
    await refresh();
    router.back();
    showToast(tr('today.catchUp.justSaved', { date: formatDay(plan.lastLogged) }), { label: tr('common.undo'), onPress: () => void undoRemoval(store, [row]).then(() => markAnswered(plan.cycleId, false)).then(refresh) });
  }
  async function notNow() {
    if (plan) await markAnswered(plan.cycleId, true);
    router.back();
  }

  const loggedDays = plan ? diffDays(plan.lastLogged, plan.start) + 1 : 0;
  const preview = plan ? Array.from({ length: diffDays(plan.to, plan.start) + 1 }, (_, k) => addDays(plan.start, k)) : [];
  const disc = (d: ISODate) => {
    const logged = d <= (plan?.lastLogged ?? d);
    const on = plan ? plan.days.indexOf(d) < n : false;
    return { logged, on };
  };
  return (
    <View style={{ flex: 1, backgroundColor: t.cardBg }} testID="screen-catch-up">
      <View style={{ paddingHorizontal: t.glass.inset, paddingTop: Platform.OS === 'android' ? insets.top + 8 : 16, paddingBottom: 8 }}>
        <Pressable testID="catch-up-grabber" accessibilityRole="button" accessibilityLabel={tr('a11y.closeSheet')} onPress={() => router.back()} style={{ alignSelf: 'center', width: 60, height: 44, marginVertical: -12, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 36, height: 5, borderRadius: 3, backgroundColor: t.hairline }} />
        </Pressable>
        <Text variant="heading" accessibilityRole="header" style={{ textAlign: 'center', marginTop: 12 }}>{tr('today.catchUp.sheetTitle')}</Text>
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: GUTTER, paddingBottom: 16, gap: 12 }}>
        {!plan ? <Text variant="bodySmall" testID="catch-up-none">{tr('today.catchUp.none')}</Text> : (<>
          <Text variant="bodySmall" color="textSecondary">{tr('today.catchUp.sheetIntro')}</Text>
          {plan.days.map((d, i) => {
            const on = i < n;
            return (
              <Card key={d} enter={i} testID={`catch-up-row-${d}`} style={{ gap: 8, opacity: on ? 1 : 0.6 }}>
                <Pressable testID={`catch-up-include-${d}`} accessibilityRole="switch" accessibilityLabel={tr('today.catchUp.include', { date: formatLong(d) })} aria-checked={on} accessibilityState={{ checked: on }} onPress={() => { haptic('select'); setChosen(toggleCatchUpDay(n, i, !on)); }} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: t.c.period, backgroundColor: on ? t.c.period : 'transparent' }} />
                  <Text variant="heading" style={{ flex: 1 }}>{formatLong(d)}</Text>
                  <Text variant="caption" color="textSecondary">{tr('calendar.summaryDay', { day: diffDays(d, plan.start) + 1 })}</Text>
                </Pressable>
                {on ? <FlowSelect day={d} value={levelOf(d)} usual={suggested[d]} onChange={(l) => setLevels((x) => ({ ...x, [d]: l }))} /> : null}
              </Card>
            );
          })}
          <Text variant="caption" accessibilityRole="header" color="textSecondary">{tr('today.catchUp.preview')}</Text>
          <View testID="catch-up-preview" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {preview.map((d) => {
              const { logged, on } = disc(d);
              const solid = logged || on;
              return (
                <View key={d} style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: solid ? t.c.period : 'transparent', borderWidth: solid ? 0 : 1, borderStyle: 'dotted', borderColor: t.c.period }}>
                  <Text variant="caption" style={{ color: solid ? (t.scheme === 'dark' ? t.c.bg : t.c.surface) : t.c.textPrimary }}>{Number(d.slice(8))}</Text>
                </View>
              );
            })}
          </View>
        </>)}
      </ScrollView>
      {plan ? (
        <View style={{ paddingHorizontal: GUTTER, paddingBottom: insets.bottom + 12, gap: 8 }}>
          <Button testID="catch-up-save" label={tr('today.catchUp.save')} accessibilityLabel={tr('today.catchUp.saveA11y', { n })} disabled={n === 0} onPress={() => void save()} />
          <Button testID="catch-up-just" kind="secondary" label={tr('today.catchUp.justN', { count: loggedDays, n: loggedDays })} onPress={() => void justThatLong()} />
          <Button testID="catch-up-not-now" kind="text" label={tr('today.catchUp.notNow')} onPress={() => void notNow()} style={{ alignSelf: 'center' }} />
        </View>
      ) : (
        <View style={{ paddingHorizontal: GUTTER, paddingBottom: insets.bottom + 12 }}><Button testID="catch-up-close" label={tr('common.done')} onPress={() => router.back()} /></View>
      )}
    </View>
  );
}

/** One row's flow: the four levels with her usual one captioned; the shown value is the suggestion until she taps another, and saving is her tap on Save. */
function FlowSelect({ value, usual, onChange, day }: { value: Level; usual: Level | undefined; onChange: (l: Level) => void; day: ISODate }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {(['spotting', 'light', 'medium', 'heavy'] as Level[]).map((l) => {
        const on = value === l;
        const flow = tr(`log.flowLevels.${l}`);
        return (
          <PressScale key={l} testID={`catch-up-flow-${day}-${l}`} accessibilityRole="radio" accessibilityLabel={usual === l ? tr('today.checkIn.usualA11y', { flow }) : flow} aria-checked={on} accessibilityState={{ checked: on }} onPress={() => { haptic('select'); onChange(l); }}
            style={{ flexGrow: 1, flexBasis: '22%', minHeight: 44, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.c.accentSoft : t.chipBg, borderWidth: 1.5, borderColor: on ? t.c.accent : 'transparent' }}>
            <Text variant="caption" color={on ? 'onAccentSoft' : 'textPrimary'} style={on ? { fontWeight: '600' } : undefined}>{flow}</Text>
            {usual === l ? <Text variant="caption" color={on ? 'onAccentSoft' : 'textSecondary'} style={{ fontSize: 10, lineHeight: 12 }}>{tr('today.checkIn.usual')}</Text> : null}
          </PressScale>
        );
      })}
    </View>
  );
}
