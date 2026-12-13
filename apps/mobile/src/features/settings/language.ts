// What the Settings rows say about the language preference (D-164).
import { availableLanguages } from '@/i18n';
import { languageOf, type LanguagePref, resolveLanguage, SOURCE } from '@/i18n/languages';
import { deviceLanguageTags } from '@/services/locale';

/** The language the phone's own setting gives the app. */
export const phoneLanguage = (): string => resolveLanguage('system', deviceLanguageTags(), availableLanguages());

/** The language the phone's own setting gives, named in itself, for the "Phone language" row. */
export const phoneLanguageName = (): string => languageOf(phoneLanguage())?.name ?? SOURCE.name;

/** The chosen language named in itself, or null when the app follows the phone. */
export const chosenLanguageName = (pref: LanguagePref): string | null => (pref === 'system' ? null : (languageOf(pref)?.name ?? SOURCE.name));
