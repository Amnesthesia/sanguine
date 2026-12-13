// The languages Sanguine is prepared for (owner, 2026-12-13, D-164): English plus the 20 target languages, and Swedish as the
// first test language. Pure: the device and the stored preference are read in services/locale.ts and state/app.ts.
// A language is offered in Settings only once copy/<tag>.json exists (D-063: no Language setting with nothing to choose).

export type Direction = 'ltr' | 'rtl';
export interface Language {
  /** BCP 47 tag, also the copy file name (copy/<tag>.json) and the i18next language code. */
  tag: string;
  /** The language's name in itself, as the picker shows it. */
  name: string;
  /** For people and tools reading the code; not shown. */
  english: string;
  dir: Direction;
}

/** The source language: every key exists in it, and anything a translation lacks falls back to it. */
export const SOURCE: Language = { tag: 'en', name: 'English', english: 'English', dir: 'ltr' };

/** The top 20 by reach in the app stores (not by speakers alone), in that rough order. Change the list here only. */
export const TARGET_LANGUAGES: readonly Language[] = [
  { tag: 'es', name: 'Español', english: 'Spanish', dir: 'ltr' },
  { tag: 'pt-BR', name: 'Português (Brasil)', english: 'Portuguese (Brazil)', dir: 'ltr' },
  { tag: 'fr', name: 'Français', english: 'French', dir: 'ltr' },
  { tag: 'de', name: 'Deutsch', english: 'German', dir: 'ltr' },
  { tag: 'zh-Hans', name: '简体中文', english: 'Chinese (Simplified)', dir: 'ltr' },
  { tag: 'zh-Hant', name: '繁體中文', english: 'Chinese (Traditional)', dir: 'ltr' },
  { tag: 'ja', name: '日本語', english: 'Japanese', dir: 'ltr' },
  { tag: 'ko', name: '한국어', english: 'Korean', dir: 'ltr' },
  { tag: 'hi', name: 'हिन्दी', english: 'Hindi', dir: 'ltr' },
  { tag: 'ar', name: 'العربية', english: 'Arabic', dir: 'rtl' },
  { tag: 'ru', name: 'Русский', english: 'Russian', dir: 'ltr' },
  { tag: 'id', name: 'Bahasa Indonesia', english: 'Indonesian', dir: 'ltr' },
  { tag: 'it', name: 'Italiano', english: 'Italian', dir: 'ltr' },
  { tag: 'tr', name: 'Türkçe', english: 'Turkish', dir: 'ltr' },
  { tag: 'pl', name: 'Polski', english: 'Polish', dir: 'ltr' },
  { tag: 'nl', name: 'Nederlands', english: 'Dutch', dir: 'ltr' },
  { tag: 'vi', name: 'Tiếng Việt', english: 'Vietnamese', dir: 'ltr' },
  { tag: 'th', name: 'ไทย', english: 'Thai', dir: 'ltr' },
  { tag: 'uk', name: 'Українська', english: 'Ukrainian', dir: 'ltr' },
  { tag: 'bn', name: 'বাংলা', english: 'Bengali', dir: 'ltr' },
];

/** Added to try the pipeline end to end before the paid translations (owner, D-164). */
export const TEST_LANGUAGES: readonly Language[] = [{ tag: 'sv', name: 'Svenska', english: 'Swedish', dir: 'ltr' }];

/** Every language a copy/<tag>.json may be written for. */
export const TRANSLATABLE: readonly Language[] = [...TARGET_LANGUAGES, ...TEST_LANGUAGES];

/**
 * Translations that a human translator wrote and the clinician check passed (PLAN.md §6.4). Any other file is a draft: it is
 * labelled as a draft in Settings, is chosen from the phone's language like any other while drafts are shown (owner, D-166), and its
 * regulatory rows (tools/ci/i18n.ts REGULATORY_PREFIXES) are left out so the fixed English wording shows.
 */
export const REVIEWED: ReadonlySet<string> = new Set<string>([]);

/** Draft translations are listed in Settings during the beta so the owner and testers can try them (D-164). Set false at public launch (BACKLOG P8-45). */
export const SHOW_DRAFT_LANGUAGES = true;

/** Right-to-left layout is not switched on yet (BACKLOG P8-45 (b)): until it is, a right-to-left language is not offered, even with a file. */
export const RTL_READY = false;

export const languageOf = (tag: string): Language | undefined => (tag === SOURCE.tag ? SOURCE : TRANSLATABLE.find((l) => l.tag === tag));

/** The user's choice: follow the phone, or one language tag. */
export type LanguagePref = 'system' | string;

export interface LanguageOption { tag: string; name: string; draft: boolean }

/** The picker's rows after "Phone language": English, then each language that has a file, reviewed ones first, by name within each group. */
export function languageOptions(available: readonly string[], showDrafts = SHOW_DRAFT_LANGUAGES, rtlReady = RTL_READY): LanguageOption[] {
  const rows = TRANSLATABLE.filter((l) => available.includes(l.tag) && (rtlReady || l.dir === 'ltr'))
    .map((l) => ({ tag: l.tag, name: l.name, draft: !REVIEWED.has(l.tag) }))
    .filter((o) => showDrafts || !o.draft)
    .sort((a, b) => Number(a.draft) - Number(b.draft) || a.name.localeCompare(b.name));
  return [{ tag: SOURCE.tag, name: SOURCE.name, draft: false }, ...rows];
}

/**
 * A translated language for the phone's preferred languages, or null (then English). `tags` are BCP 47 tags in the user's order.
 * Tries the exact tag (`pt-BR`), then the script (`zh-Hans-CN`, and `zh-TW`/`zh-HK`/`zh-MO` as Traditional, other `zh` as Simplified),
 * then the bare language (`de-AT` to `de`). `pt-PT` is not stretched to `pt-BR`: a region-tagged file is used only for its region.
 */
export function pickTranslated(tags: readonly string[], available: readonly string[]): string | null {
  const has = (t: string) => available.find((a) => a.toLowerCase() === t.toLowerCase()) ?? null;
  for (const raw of tags) {
    const tag = raw.replace(/_/g, '-');
    const [lang = '', ...rest] = tag.split('-');
    const script = rest.find((p) => /^[A-Za-z]{4}$/.test(p));
    const region = rest.find((p) => /^[A-Za-z]{2}$|^\d{3}$/.test(p))?.toUpperCase();
    const hit =
      has(tag) ??
      (script ? has(`${lang}-${script}`) : null) ??
      (lang.toLowerCase() === 'zh' && !script ? has(region === 'TW' || region === 'HK' || region === 'MO' ? 'zh-Hant' : 'zh-Hans') : null) ??
      has(lang);
    if (hit) return hit;
  }
  return null;
}

/** The language the app shows: the stored choice when it still has copy, else the phone's language when the app offers it
 *  (drafts included while they are shown, owner D-166), else English. */
export function resolveLanguage(pref: LanguagePref, deviceTags: readonly string[], available: readonly string[], rtlReady = RTL_READY, showDrafts = SHOW_DRAFT_LANGUAGES): string {
  const usable = available.filter((t) => rtlReady || directionOf(t) === 'ltr');
  if (pref !== 'system') return pref === SOURCE.tag || usable.includes(pref) ? pref : SOURCE.tag;
  return pickTranslated(deviceTags, usable.filter((t) => showDrafts || REVIEWED.has(t))) ?? SOURCE.tag;
}

export const directionOf = (tag: string): Direction => languageOf(tag)?.dir ?? 'ltr';
