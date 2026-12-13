import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { phoneLanguage, phoneLanguageName } from '@/features/settings/language';
import { availableLanguages } from '@/i18n';
import { languageOptions, type LanguagePref } from '@/i18n/languages';
import { useApp } from '@/state/app';
import { useTheme } from '@/theme';
import { Card } from '@/ui/Card';
import { SubScreen } from '@/ui/SubScreen';
import { Text } from '@/ui/Text';

/**
 * Settings > Language (D-164): "Phone language", English, then every language with copy. Each row names the language in itself,
 * so someone who cannot read the current language can still find their own. A draft is labelled and explained.
 */
export default function LanguageScreen() {
  const { t } = useTranslation();
  const th = useTheme();
  const { prefs, updatePrefs } = useApp();
  const options: Array<{ value: LanguagePref; label: string; sub?: string; draft: boolean; lang?: string }> = [
    { value: 'system', label: t('settings.language.phone'), sub: t('settings.language.phoneDesc', { name: phoneLanguageName() }), draft: false },
    ...languageOptions(availableLanguages()).map((o) => ({ value: o.tag, label: o.name, lang: o.tag, draft: o.draft, ...(o.draft ? { sub: t('settings.language.draft') } : {}) })),
  ];
  // the language on screen, whether she chose it or the phone did (D-166): a draft is explained either way
  const shown = prefs.language === 'system' ? phoneLanguage() : prefs.language;
  const chosenDraft = options.find((o) => o.value === shown)?.draft ?? false;
  return (
    <SubScreen testID="screen-language" title={t('settings.language.title')}>
      {/* above the list: with 22 rows a note below it would be off screen when a draft is chosen (D-165) */}
      {chosenDraft ? <Text testID="language-draft-note" variant="bodySmall" color="textSecondary">{t('settings.language.draftNote')}</Text> : null}
      <Card style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
        <View accessibilityRole="radiogroup">
          {options.map((o, i) => {
            const on = o.value === prefs.language;
            const label = o.sub ? `${o.label}. ${o.sub}` : o.label;
            return (
              <Pressable key={o.value} testID={`language-${o.value}`} accessibilityRole="radio" accessibilityLabel={label} accessibilityLanguage={o.lang} aria-checked={on} accessibilityState={{ selected: on, checked: on }} onPress={() => void updatePrefs({ language: o.value })}
                style={{ minHeight: 56, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 14, borderBottomWidth: i === options.length - 1 ? 0 : 1, borderBottomColor: th.hairline }}>
                <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? th.c.accent : th.c.textSecondary, alignItems: 'center', justifyContent: 'center' }}>
                  {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: th.c.accent }} /> : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={on ? { fontWeight: '600', color: th.c.onAccentSoft } : undefined}>{o.label}</Text>
                  {o.sub ? <Text variant="bodySmall" color="textSecondary">{o.sub}</Text> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      </Card>
    </SubScreen>
  );
}
