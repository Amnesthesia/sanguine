// The source of a tidbit, in a bottom sheet like the guidance Sources (P8-55): the evidence word, the full citation and the address as text.
import { useTranslation } from 'react-i18next';
import { Modal, ScrollView, View } from 'react-native';
import { useTheme } from '@/theme';
import { Button } from '@/ui/Button';
import { Text } from '@/ui/Text';
import { sourceOf, type Tidbit } from './tidbits';

export function TidbitSheet({ tidbit, onClose }: { tidbit: Tidbit | undefined; onClose: () => void }) {
  const th = useTheme();
  const { t } = useTranslation();
  if (!tidbit) return null;
  const src = sourceOf(tidbit);
  return (
    <Modal transparent animationType="slide" visible onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' }}>
        <View testID="tidbit-sheet" accessibilityViewIsModal aria-modal style={{ maxHeight: '80%', backgroundColor: th.cardBg, borderTopLeftRadius: th.radius.sheet, borderTopRightRadius: th.radius.sheet }}>
          <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 12, gap: 12 }}>
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ alignSelf: 'center', width: 36, height: 5, borderRadius: 3, backgroundColor: th.hairline }} />
            <Text variant="heading" accessibilityRole="header">{t('tidbits.sheetTitle')}</Text>
            <Text>{tidbit.text}</Text>
            <Text variant="bodySmall" testID="tidbit-sheet-grade">{t(`guidance.evidence.${tidbit.grade}`)}</Text>
            {src ? <Text variant="bodySmall" testID="tidbit-sheet-citation">{src.citation}</Text> : null}
            {src?.url ? <Text variant="caption" color="textSecondary" selectable testID="tidbit-sheet-url">{t('tidbits.address', { url: src.url })}</Text> : null}
            <Text variant="caption" color="textSecondary">{t('tidbits.sheetBody')}</Text>
            <Button testID="tidbit-sheet-close" kind="secondary" label={t('tidbits.close')} onPress={onClose} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
