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

/** The source copy, always loaded. A translated file is loaded when its language is chosen; it may lack keys and falls back to en-AU. */
export const resources: Record<string, { translation: Record<string, unknown> }> = { [SOURCE_CODE]: { translation: sourceTree() } };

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

/** Loads a translated language's copy once (D-165). */
export async function loadLanguage(tag: string): Promise<boolean> {
  const loader = TRANSLATIONS[tag];
  if (!loader) return false;
  if (!i18next.hasResourceBundle(tag, 'translation')) i18next.addResourceBundle(tag, 'translation', await loader());
  return true;
}

/** Switches the copy to a tag from `availableLanguages` (`en` is the source), loading its file first. */
export async function setLanguage(tag: string): Promise<void> {
  await i18next.changeLanguage(tag !== SOURCE.tag && (await loadLanguage(tag)) ? tag : SOURCE_CODE);
}

/** The picker's tag for the language showing now. */
export const currentLanguage = (): string => (i18next.language === SOURCE_CODE ? SOURCE.tag : i18next.language);

export default i18next;
