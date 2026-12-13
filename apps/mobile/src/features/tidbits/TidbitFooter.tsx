// A "Did you know?" line for a wait or an empty screen (P8-55): under the progress bar of an import, backup, sync, export or report, in the onboarding
// import and in the empty Insights. No cross and no sheet: it is there while she waits. Nothing renders when the setting is off.
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Text } from '@/ui/Text';
import { sourceOf } from './tidbits';
import { useWaitTidbit } from './useTidbit';

export function TidbitFooter({ salt, teenSafeOnly = false }: { salt: string; teenSafeOnly?: boolean }) {
  const { t } = useTranslation();
  const tidbit = useWaitTidbit(salt, teenSafeOnly);
  if (!tidbit) return null;
  const src = sourceOf(tidbit);
  return (
    <View testID={`tidbit-${salt}`} accessible accessibilityRole="summary" accessibilityLabel={`${t('tidbits.title')}. ${tidbit.text}`} style={{ gap: 2, paddingTop: 4 }}>
      <Text variant="caption" color="textSecondary">{t('tidbits.title')}</Text>
      <Text variant="bodySmall">{tidbit.text}</Text>
      <Text variant="caption" color="textSecondary">{`${t(`guidance.evidence.${tidbit.grade}`)}${src ? `. ${src.citation}` : ''}`}</Text>
    </View>
  );
}
