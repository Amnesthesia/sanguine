// The toolbar parts of "Edit period" (P8-52): the button that starts it, and the strip with the hint, Cancel and Done while it runs.
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useTheme } from '@/theme';
import { haptic } from '@/ui/haptics';
import { PressScale } from '@/ui/motion';
import { Text } from '@/ui/Text';

export function EditPeriodButton({ onPress }: { onPress: () => void }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  return (
    <PressScale testID="cal-edit-period" accessibilityRole="button" accessibilityLabel={tr('calendar.editPeriod.button')} onPress={() => { haptic('select'); onPress(); }} style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 22, justifyContent: 'center', backgroundColor: t.cardBg, borderWidth: 1, borderColor: t.hairline }}>
      <Text variant="bodySmall" style={{ color: t.c.textOnGlass, fontWeight: '600' }}>{tr('calendar.editPeriod.button')}</Text>
    </PressScale>
  );
}

/** Done is the one filled capsule (D-123); Cancel is a glass pill. Text on glass is `textOnGlass`; on the filled capsule, the accent's own ink. */
export function EditPeriodBar({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  return (
    <View testID="cal-edit-bar" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 6, paddingBottom: 2 }}>
      <Text variant="bodySmall" accessibilityLiveRegion="polite" style={{ flex: 1, color: t.c.textOnGlass }}>{tr('calendar.editPeriod.hint')}</Text>
      <PressScale testID="cal-edit-cancel" accessibilityRole="button" accessibilityLabel={tr('common.cancel')} onPress={onCancel} style={{ minHeight: 44, minWidth: 44, paddingHorizontal: 14, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: t.cardBg, borderWidth: 1, borderColor: t.hairline }}>
        <Text variant="bodySmall" style={{ color: t.c.textOnGlass, fontWeight: '600' }}>{tr('common.cancel')}</Text>
      </PressScale>
      <PressScale testID="cal-edit-done" accessibilityRole="button" accessibilityLabel={tr('common.done')} onPress={onDone} style={{ minHeight: 44, minWidth: 44, paddingHorizontal: 16, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.accent }}>
        <Text variant="bodySmall" style={{ color: t.c.onAccent, fontWeight: '700' }}>{tr('common.done')}</Text>
      </PressScale>
    </View>
  );
}
