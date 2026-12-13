// The device's language and calendar settings (PLAN.md §6.4), read through expo-localization. The rules themselves are in i18n/locale.ts.
import { getCalendars, getLocales } from 'expo-localization';
import { type Locale, pickLocale, type WeekStart, weekStartFrom } from '@/i18n/locale';

/** The phone's preferred languages, most preferred first (BCP 47). */
export const deviceLanguageTags = (): string[] => getLocales().map((l) => l.languageTag);
export const deviceLocale = (): Locale => pickLocale(deviceLanguageTags());
export const deviceWeekStart = (): WeekStart => weekStartFrom(getCalendars()[0]?.firstWeekday);
export const deviceRegion = (): string | null => getLocales()[0]?.regionCode ?? null;
