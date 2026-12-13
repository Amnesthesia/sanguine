// Applies the language preference (D-164): the copy, and the language dates are written in. Right-to-left layout is not switched
// here yet: no right-to-left translation exists, and Arabic needs expo-localization's `supportsRTL` (a native change) first (BACKLOG P8-45).
import { availableLanguages, setLanguage } from '@/i18n';
import { type LanguagePref, resolveLanguage } from '@/i18n/languages';
import { setFormatLanguage } from '@/ui/format';
import { deviceLanguageTags } from './locale';

/** Shows the copy in the language `pref` resolves to on this phone, and returns that tag. */
export async function applyLanguage(pref: LanguagePref): Promise<string> {
  const tag = resolveLanguage(pref, deviceLanguageTags(), availableLanguages());
  await setLanguage(tag);
  setFormatLanguage(tag);
  return tag;
}
