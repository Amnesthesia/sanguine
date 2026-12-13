// Today's "Did you know?" card (P8-55, D-NEW-P8-55): one short sourced fact a day under the estimate card, with its evidence word and a Source link.
// The cross hides it until tomorrow; Settings > Appearance turns it off. This relaxes PLAN.md §8.1 rule 1 for tidbits only.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import type { GuidePhase } from '@/features/guidance/guidance';
import { Card } from '@/ui/Card';
import { PressScale } from '@/ui/motion';
import { Text } from '@/ui/Text';
import { TidbitSheet } from './TidbitSheet';
import { useTodayTidbit } from './useTidbit';

export function TidbitCard({ phase, teen }: { phase: GuidePhase | undefined; teen: boolean }) {
  const { t } = useTranslation();
  const { tidbit, hide } = useTodayTidbit(phase, teen);
  const [open, setOpen] = useState(false);
  if (!tidbit) return null;
  return (
    <Card testID="tidbit-card" accessibilityRole="summary" accessibilityLabel={`${t('tidbits.title')}. ${tidbit.text}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text variant="heading" accessibilityRole="header">{t('tidbits.title')}</Text>
        <PressScale testID="tidbit-hide" accessibilityRole="button" accessibilityLabel={t('tidbits.hideA11y')} onPress={hide} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', marginRight: -10 }}>
          <Text color="textSecondary" accessibilityElementsHidden importantForAccessibility="no">{'✕'}</Text>
        </PressScale>
      </View>
      <Text variant="bodySmall" testID="tidbit-text">{tidbit.text}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text variant="caption" color="textSecondary" testID="tidbit-grade">{t(`guidance.evidence.${tidbit.grade}`)}</Text>
        <PressScale testID="tidbit-source" accessibilityRole="button" accessibilityLabel={t('tidbits.sourceA11y')} onPress={() => setOpen(true)} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}>
          <Text variant="bodySmall" color="textSecondary" style={{ textDecorationLine: 'underline' }}>{t('tidbits.source')}</Text>
        </PressScale>
      </View>
      {open ? <TidbitSheet tidbit={tidbit} onClose={() => setOpen(false)} /> : null}
    </Card>
  );
}
