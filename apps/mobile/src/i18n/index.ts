// i18next with the copy files. Interpolation uses {name} (ICU-style braces) to match copy/*.json.
// Plurals use i18next's `key_one` / `key_other` (and `_zero`, `_two`, `_few`, `_many` where a language has them), chosen by the
// `count` option; i18n/plural.ts supplies the rules when the JS engine has no Intl.PluralRules.
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { SOURCE } from './languages';
import { installPluralRules } from './plural';
import { sourceTree } from './source';
import { TRANSLATIONS } from './translations';

installPluralRules();

/** i18next's code for the source copy. The English variants (en-GB, en-US) share it (D-063); the picker calls it `en`. */
export const SOURCE_CODE = 'en-AU';

/** Copy for every language we have: en-AU is complete; a translated file may lack keys and falls back to it. */
export const resources: Record<string, { translation: Record<string, unknown> }> = { [SOURCE_CODE]: { translation: sourceTree() } };
for (const [lang, tree] of Object.entries(TRANSLATIONS)) resources[lang] = { translation: tree };

/** Language tags with copy, for the picker and the device match (the source counts as `en`). */
export const availableLanguages = (): string[] => [SOURCE.tag, ...Object.keys(TRANSLATIONS)];

void i18next.use(initReactI18next).init({
  resources,
  lng: SOURCE_CODE,
  fallbackLng: SOURCE_CODE,
  interpolation: { prefix: '{', suffix: '}', escapeValue: false },
  returnNull: false,
  initAsync: false,
});

/** Switches the copy to a tag from `availableLanguages` (`en` is the source). */
export async function setLanguage(tag: string): Promise<void> {
  await i18next.changeLanguage(tag === SOURCE.tag || !TRANSLATIONS[tag] ? SOURCE_CODE : tag);
}

/** The picker's tag for the language showing now. */
export const currentLanguage = (): string => (i18next.language === SOURCE_CODE ? SOURCE.tag : i18next.language);

export default i18next;
