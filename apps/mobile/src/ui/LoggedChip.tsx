import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useTheme } from '@/theme';
import { haptic } from './haptics';
import { exitCard, PressScale, useEnterCard, useListLayout } from './motion';
import { Text } from './Text';

export function LoggedChip({ label, mark, onRemove }: { label: string; mark: 'flow' | 'symptom' | 'other'; onRemove: () => void }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const entering = useEnterCard(0);
  const layout = useListLayout();
  return (
    <Animated.View entering={entering} exiting={exitCard()} layout={layout} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%', alignSelf: 'flex-start', paddingLeft: 10, borderRadius: 18, backgroundColor: t.cardBg, borderWidth: 1, borderColor: t.hairline }}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: mark === 'flow' ? 9 : 6, height: mark === 'flow' ? 10 : 6, borderRadius: mark === 'flow' ? 5 : 3, borderTopLeftRadius: mark === 'flow' ? 0 : 3, transform: [{ rotate: mark === 'flow' ? '45deg' : '0deg' }], backgroundColor: mark === 'flow' ? t.c.period : mark === 'symptom' ? t.c.accent : t.c.textSecondary }} />
      <Text variant="bodySmall" style={{ flexShrink: 1 }}>{label}</Text>
      <PressScale accessibilityRole="button" accessibilityLabel={tr('contentKit.remove', { label })} onPress={() => { haptic('remove'); onRemove(); }} style={{ minWidth: 44, minHeight: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }}>
        <Text color="textSecondary" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">✕</Text>
      </PressScale>
    </Animated.View>
  );
}
