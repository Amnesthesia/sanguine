// Date formatting for the UI. Calendar days only: dates are formatted in UTC so the local zone never shifts them.
// English keeps the product's fixed forms ("10 Oct", "Sep"); any other language uses Intl in that language (D-164).
import { parseISO } from '@sanguine/engine';
import type { Locale } from '@/i18n/locale';

let locale: Locale = 'en-AU';
/** A translated UI language (for example `sv`), or null while the copy is English. */
let language: string | null = null;
/** The device's English variant (PLAN.md §6.4): US writes "Oct 10", the others "10 Oct". Set once at start. */
export function setFormatLocale(l: Locale): void { locale = l; }
/** The copy's language: `en` (or null) keeps the English forms, any other tag formats dates in that language. */
export function setFormatLanguage(tag: string | null): void { language = tag && tag !== 'en' ? tag : null; }
const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(language ?? locale, { ...opts, timeZone: 'UTC' });
const us = () => language === null && locale === 'en-US';
const when = (iso: string) => new Date(parseISO(iso));
/** Fixed short month names: Intl gives "Sept" for en-AU, the product copy uses "Sep" (PLAN.md §9.6). */
export const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const monthShort = (iso: string) => (language ? fmt({ month: 'short' }).format(when(iso)) : (MONTHS_SHORT[Number(iso.slice(5, 7)) - 1] as string));

export const formatDay = (iso: string): string => (language ? fmt({ day: 'numeric', month: 'short' }).format(when(iso)) : us() ? `${monthShort(iso)} ${Number(iso.slice(8, 10))}` : `${Number(iso.slice(8, 10))} ${monthShort(iso)}`);
export const formatDayYear = (iso: string): string => (language ? fmt({ day: 'numeric', month: 'short', year: 'numeric' }).format(when(iso)) : us() ? `${formatDay(iso)}, ${iso.slice(0, 4)}` : `${formatDay(iso)} ${iso.slice(0, 4)}`);
export const formatLong = (iso: string): string => fmt({ weekday: 'long', day: 'numeric', month: 'long' }).format(when(iso));
/** "3 October 2026": the full date in words (onboarding's chosen first day). */
export const formatDateLong = (iso: string): string => fmt({ day: 'numeric', month: 'long', year: 'numeric' }).format(when(iso));
export const formatMonthShort = (iso: string): string => monthShort(iso);
export const formatMonthName = (iso: string): string => fmt({ month: 'long' }).format(when(iso));
export const formatMonthYear = (iso: string): string => fmt({ month: 'long', year: 'numeric' }).format(when(iso));
export const formatWeekday = (iso: string): string => fmt({ weekday: 'long' }).format(when(iso));

/** "12–17 Nov" within a month, "30 Oct – 2 Nov" across months (PLAN.md §2.3 style). */
export function formatRange(lo: string, hi: string): string {
  if (lo === hi) return formatDay(lo);
  // other languages order day and month differently, so a range there names both ends in full
  if (lo.slice(0, 7) === hi.slice(0, 7) && !language) return us() ? `${formatDay(lo)}–${Number(hi.slice(8, 10))}` : `${Number(lo.slice(8, 10))}–${formatDay(hi)}`;
  return `${formatDay(lo)} – ${formatDay(hi)}`;
}
