// End-of-cycle recap card (P8-49): the model drawn as a Card. Shown on Today for a few days after a new period starts (dismissable) and
// permanently at the top of the cycle's own screen. It enters with the shared spring and the length numeral rolls in (ui/motion).
import type { CycleRecord } from '@sanguine/engine';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';
import { ledgerRows } from '@/data/ledger';
import { energyDays } from '@/features/logging/actions';
import { useApp } from '@/state/app';
import { useTheme } from '@/theme';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { formatDay, formatRange } from '@/ui/format';
import { haptic } from '@/ui/haptics';
import { Roll } from '@/ui/motion';
import { Text } from '@/ui/Text';
import { useFontScale } from '@/ui/useFontScale';
import { type LedgerFact, type RecapModel, recapModel } from './recapModel';

type Tr = (k: string, o?: Record<string, unknown>) => string;

/** The sentences of a model, as data for the card and the tests. */
export function recapLines(m: RecapModel, tr: Tr) {
  const l = m.length;
  const length = l.kind === 'plain' ? tr('recap.lengthPlain', { n: l.n })
    : tr(l.kind === 'within' ? 'recap.lengthWithin' : l.kind === 'longer' ? 'recap.lengthLonger' : 'recap.lengthShorter', { n: l.n, lo: l.lo, hi: l.hi });
  const a = m.accuracy;
  const accuracy = !a ? undefined : a.kind === 'inside' ? tr('recap.accuracyInside', { range: formatRange(a.lo, a.hi) })
    : tr(a.kind === 'after' ? 'recap.accuracyAfter' : 'recap.accuracyBefore', { count: a.days, n: a.days, range: formatRange(a.lo, a.hi) });
  const bleed = !m.bleed ? undefined : `${tr('recap.bleedLabel')}: ${m.bleed.kind === 'days' ? tr('recap.bleedDays', { count: m.bleed.n, n: m.bleed.n }) : tr('recap.bleedUnknown')}`;
  const symptoms = m.symptoms.map((s) => {
    const name = tr(`symptom.${s.code}`, { defaultValue: s.code });
    return s.n === 1 || s.from === s.to ? tr('recap.symptomOne', { name, from: s.from }) : tr('recap.symptomSpread', { name, n: s.n, from: s.from, to: s.to });
  });
  const r = m.rangeChange;
  const range = r ? tr(r.kind === 'down' ? 'recap.rangeDown' : r.kind === 'up' ? 'recap.rangeUp' : 'recap.rangeSame', { now: r.now, before: r.before }) : undefined;
  const setAside = m.setAside ? tr('recap.setAside', { quality: tr(`insights.quality.${m.setAside}`) }) : undefined;
  return { length, accuracy, bleed, symptoms, range, setAside };
}

/** Energy by cycle day: a line with a dot on every logged day, so the shape never rests on colour. */
function EnergyCurve({ m }: { m: RecapModel }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const fs = Math.min(Math.max(useFontScale(), 1), 2);
  const w = 260;
  const h = 56 * fs;
  const pad = 6;
  const days = m.energy.map((e) => e.day);
  const span = Math.max(1, (days[days.length - 1] as number) - (days[0] as number));
  const x = (d: number) => pad + ((d - (days[0] as number)) / span) * (w - 2 * pad);
  const y = (lv: number) => h - pad - ((lv - 1) / 4) * (h - 2 * pad);
  const levels = m.energy.map((e) => e.level);
  return (
    <View testID="recap-energy" accessible accessibilityRole="image" accessibilityLabel={tr('recap.energyA11y', { n: m.energy.length, lo: Math.min(...levels), hi: Math.max(...levels) })} style={{ gap: 4 }}>
      <Text variant="caption" color="textSecondary">{tr('recap.energyTitle')}</Text>
      <Svg width={w} height={h}>
        <Line x1={pad} x2={w - pad} y1={h - pad} y2={h - pad} stroke={t.c.border} strokeWidth={1} />
        <Polyline points={m.energy.map((e) => `${x(e.day)},${y(e.level)}`).join(' ')} fill="none" stroke={t.c.success} strokeWidth={1.5} />
        {m.energy.map((e) => <Circle key={e.day} cx={x(e.day)} cy={y(e.level)} r={2.5} fill={t.c.success} />)}
      </Svg>
    </View>
  );
}

/** The ledger row for a cycle (D-162, D-172): none yet right after the period was logged, because a re-score can run a moment after the write;
 *  the card shows without the accuracy line and gains it when the row lands (one retry after the store's pass settles). */
export function useLedgerFact(cycleId: string): LedgerFact | undefined {
  const { db, store, version } = useApp();
  const [fact, setFact] = useState<LedgerFact | undefined>();
  // biome-ignore lint/correctness/useExhaustiveDependencies: `version` re-reads after every write
  useEffect(() => {
    if (!db) return;
    let live = true;
    const read = async () => {
      const r = (await ledgerRows(db)).find((x) => x.cycleId === cycleId);
      return r ? { lo80: r.lo80, hi80: r.hi80, actual: r.actual } : undefined;
    };
    void (async () => {
      let f = await read();
      if (!f && store) { await store.ledgerSettled(); f = await read(); }
      if (live) setFact(f);
    })();
    return () => { live = false; };
  }, [db, store, cycleId, version]);
  return fact;
}

export function RecapCard({ cycle, records, enter = 0, onDismiss, onOpen }: { cycle: CycleRecord; records: readonly CycleRecord[]; enter?: number; onDismiss?: () => void; onOpen?: () => void }) {
  const { t: tr } = useTranslation();
  const { db, history, prediction, version } = useApp();
  const ledger = useLedgerFact(cycle.id);
  const [energy, setEnergy] = useState<Array<{ day: string; level: number }>>([]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `version` re-reads after every write
  useEffect(() => { if (db) void energyDays(db).then(setEnergy); }, [db, version]);
  const latest = useMemo(() => records.filter((c) => c.nextStart !== undefined).sort((a, b) => b.start.localeCompare(a.start))[0], [records]);
  const next = prediction?.nextPeriod?.i80;
  const model = useMemo(
    () => recapModel({ cycle, records, logs: history?.logs ?? [], energy, ledger, nextRange: latest?.id === cycle.id && next ? { lo: next.lo, hi: next.hi } : undefined }),
    [cycle, records, history, energy, ledger, latest, next],
  );
  const lines = recapLines(model, tr as Tr);
  return (
    <Card testID="recap-card" enter={enter} accessibilityRole="summary" style={{ gap: 10 }}>
      <Text variant="heading" accessibilityRole="header">{tr('recap.title')}</Text>
      <Text variant="caption" color="textSecondary">{tr('recap.span', { from: formatDay(model.start), to: formatDay(model.end) })}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Roll id={String(model.length.n)}><Text tabular maxFontSizeMultiplier={1.3} style={{ fontSize: 44, lineHeight: 48, fontWeight: '700' }}>{model.length.n}</Text></Roll>
        </View>
        <Text testID="recap-length" style={{ flex: 1 }}>{lines.length}</Text>
      </View>
      {lines.setAside ? <Text testID="recap-set-aside">{lines.setAside}</Text> : null}
      {lines.accuracy ? <Text testID="recap-accuracy">{lines.accuracy}</Text> : null}
      {lines.bleed ? <Text testID="recap-bleed">{lines.bleed}</Text> : null}
      {lines.symptoms.length ? (
        <View testID="recap-symptoms" style={{ gap: 2 }}>
          <Text variant="caption" color="textSecondary">{tr('recap.symptomsTitle')}</Text>
          {lines.symptoms.map((s) => <Text key={s} variant="bodySmall">{s}</Text>)}
          <Text variant="caption" color="textSecondary">{tr('recap.symptomsNote')}</Text>
        </View>
      ) : null}
      {model.energy.length ? <EnergyCurve m={model} /> : null}
      {lines.range ? <Text testID="recap-range">{lines.range}</Text> : null}
      {onOpen || onDismiss ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {onOpen ? <Button testID="recap-open" kind="secondary" label={tr('recap.open')} accessibilityLabel={tr('recap.openA11y', { date: formatDay(model.start) })} style={{ flex: 1 }} onPress={onOpen} /> : null}
          {onDismiss ? <Button testID="recap-dismiss" kind="secondary" label={tr('recap.dismiss')} accessibilityLabel={tr('recap.dismissA11y')} style={{ flex: 1 }} onPress={() => { haptic('select'); onDismiss(); }} /> : null}
        </View>
      ) : null}
    </Card>
  );
}
