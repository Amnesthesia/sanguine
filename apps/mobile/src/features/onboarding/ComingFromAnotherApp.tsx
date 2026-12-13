// Step 5's "Coming from another app?" (P8-51): one row per source, shown only once the data-handling acknowledgement (and the EU/UK
// explicit one) is ticked, so nothing is offered, let alone read, before she has agreed. The four file rows share one picker (`pickAndImport`
// sniffs the file); Clue opens its guide once setup is finished, because Settings is behind the onboarding gate.
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import type { ImportOutcome } from '@/features/import/useImport';
import { useTheme } from '@/theme';
import { TidbitFooter } from '@/features/tidbits/TidbitFooter';
import { Text } from '@/ui/Text';

export type FromAppRow = 'health' | 'clue' | 'naturalCycles' | 'drip' | 'sanguine' | 'csv';

interface Props {
  healthLabel: string;
  healthNote: boolean;
  clueNote: boolean;
  busy: boolean;
  outcome: ImportOutcome | undefined;
  /** the import brought in at least one period, so an estimate exists */
  hasPeriods: boolean;
  onPick: (row: FromAppRow) => void;
}

export function ComingFromAnotherApp({ healthLabel, healthNote, clueNote, busy, outcome, hasPeriods, onPick }: Props) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const rows: { id: FromAppRow; testID: string; title: string; desc?: string }[] = [
    { id: 'health', testID: 'health-offer', title: healthLabel },
    { id: 'clue', testID: 'from-clue', title: tr('onboarding.s5.fromApp.clue.title'), desc: tr('onboarding.s5.fromApp.clue.desc') },
    { id: 'naturalCycles', testID: 'from-natural-cycles', title: tr('onboarding.s5.fromApp.naturalCycles.title'), desc: tr('onboarding.s5.fromApp.naturalCycles.desc') },
    { id: 'drip', testID: 'from-drip', title: tr('onboarding.s5.fromApp.drip.title'), desc: tr('onboarding.s5.fromApp.drip.desc') },
    { id: 'sanguine', testID: 'from-sanguine', title: tr('onboarding.s5.fromApp.sanguine.title'), desc: tr('onboarding.s5.fromApp.sanguine.desc') },
    { id: 'csv', testID: 'from-csv', title: tr('onboarding.s5.fromApp.csv.title'), desc: tr('onboarding.s5.fromApp.csv.desc') },
  ];
  const line = { fill: 'none', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  const note = (id: string, text: string): ReactNode => <Text variant="bodySmall" color="textSecondary" testID={id}>{text}</Text>;
  return (
    <View testID="from-app" style={{ gap: 8, marginTop: 4 }}>
      <Text variant="heading" accessibilityRole="header">{tr('onboarding.s5.fromApp.title')}</Text>
      <Text variant="bodySmall" color="textSecondary">{tr('onboarding.s5.fromApp.body')}</Text>
      <View style={{ borderRadius: 24, backgroundColor: t.chipBg, overflow: 'hidden' }}>
        {rows.map((r, i) => (
          <Pressable key={r.id} testID={r.testID} accessibilityRole="button" accessibilityLabel={r.desc ? `${r.title}. ${r.desc}` : r.title}
            disabled={busy} aria-disabled={busy || undefined} onPress={() => onPick(r.id)}
            style={{ minHeight: 56, paddingHorizontal: 16, paddingVertical: 10, justifyContent: 'center', opacity: busy ? 0.5 : 1, ...(i > 0 ? { borderTopWidth: 1, borderTopColor: t.hairline } : null) }}>
            <Text style={{ fontSize: 16, lineHeight: 22, fontWeight: '600' }}>{r.title}</Text>
            {r.desc ? <Text variant="bodySmall" color="textSecondary">{r.desc}</Text> : null}
          </Pressable>
        ))}
      </View>
      {busy ? <Text variant="bodySmall" color="textSecondary" testID="from-busy" accessibilityLiveRegion="polite">{tr('onboarding.s5.fromApp.busy')}</Text> : null}
      {busy ? <TidbitFooter salt="onboarding" teenSafeOnly /> : null}
      {healthNote ? note('health-note', tr('onboarding.s5.healthLater')) : null}
      {clueNote ? note('clue-note', tr('onboarding.s5.fromApp.clueNote')) : null}
      {outcome?.kind === 'done' ? (
        <View testID="from-result" accessibilityLiveRegion="polite" style={{ gap: 6, padding: 14, borderRadius: 18, backgroundColor: t.chipBg }}>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Svg width={24} height={24} viewBox="0 0 28 28"><Circle cx={14} cy={14} r={12} stroke={t.c.success} {...line} /><Path d="M8.5 14.5L12.5 18.5L19.5 10" stroke={t.c.success} {...line} /></Svg></View>
            <Text variant="heading" accessibilityRole="header" style={{ flex: 1 }}>{tr(hasPeriods ? 'onboarding.s5.fromApp.ready' : 'onboarding.s5.fromApp.noPeriods')}</Text>
          </View>
          {outcome.parts.paras.map((p) => <Text key={p}>{p}</Text>)}
          {outcome.parts.problems.length > 0 ? <Text variant="bodySmall" color="textSecondary">{`${tr('settings.privacy.importSkipped')} ${outcome.parts.problems.join('; ')}${outcome.parts.more ? ` ${outcome.parts.more}` : ''}`}</Text> : null}
          <Text variant="bodySmall" color="textSecondary">{tr(hasPeriods ? 'onboarding.s5.fromApp.readyBody' : 'onboarding.s5.fromApp.noPeriodsBody')}</Text>
        </View>
      ) : null}
      {outcome?.kind === 'failed' ? <Text variant="bodySmall" testID="from-error" accessibilityLiveRegion="polite" style={{ color: t.c.cautionText }}>{outcome.text}</Text> : null}
      {outcome?.kind === 'cannotOpen' ? <Text variant="bodySmall" testID="from-error" accessibilityLiveRegion="polite" style={{ color: t.c.cautionText }}>{`${tr('settings.importClue.cannotOpen.title')}. ${tr('settings.importClue.cannotOpen.body')}`}</Text> : null}
    </View>
  );
}
