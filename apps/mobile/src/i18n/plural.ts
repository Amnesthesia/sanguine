// Cardinal plural categories for the languages in i18n/languages.ts, for whole numbers (every count the copy passes is one).
// i18next picks `key_one`, `key_few` and so on with Intl.PluralRules. Hermes may not have it; i18next then treats every language
// as English (one/other), which is wrong for Polish, Russian, Ukrainian and Arabic. `installPluralRules` fills the gap only
// when Intl.PluralRules is missing. The rules are CLDR's, restricted to integers; plural.test.ts checks them against Node's ICU.

export type PluralCategory = 'zero' | 'one' | 'two' | 'few' | 'many' | 'other';
type Rule = (n: number) => PluralCategory;

const onlyOther: Rule = () => 'other';
const oneIfOne: Rule = (n) => (n === 1 ? 'one' : 'other');
const oneIfZeroOrOne: Rule = (n) => (n === 0 || n === 1 ? 'one' : 'other');
/** fr, es, it, pt: a non-zero multiple of a million is `many` ("1 000 000 de jours"). */
const romance = (one: Rule): Rule => (n) => (n !== 0 && n % 1_000_000 === 0 ? 'many' : one(n));
const eastSlavic: Rule = (n) => {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return 'one';
  if (m10 >= 2 && m10 <= 4 && !(m100 >= 12 && m100 <= 14)) return 'few';
  return 'many';
};
const polish: Rule = (n) => {
  if (n === 1) return 'one';
  const m10 = n % 10;
  const m100 = n % 100;
  return m10 >= 2 && m10 <= 4 && !(m100 >= 12 && m100 <= 14) ? 'few' : 'many';
};
const arabic: Rule = (n) => {
  const m100 = n % 100;
  if (n === 0) return 'zero';
  if (n === 1) return 'one';
  if (n === 2) return 'two';
  if (m100 >= 3 && m100 <= 10) return 'few';
  if (m100 >= 11 && m100 <= 99) return 'many';
  return 'other';
};

/** By the language part of the tag. Categories are listed in CLDR order (i18next sorts them itself). */
const EN = { rule: oneIfOne, categories: ['one', 'other'] as PluralCategory[] };
const RULES: Record<string, { rule: Rule; categories: PluralCategory[] }> = {
  en: EN,
  sv: { rule: oneIfOne, categories: ['one', 'other'] },
  de: { rule: oneIfOne, categories: ['one', 'other'] },
  nl: { rule: oneIfOne, categories: ['one', 'other'] },
  tr: { rule: oneIfOne, categories: ['one', 'other'] },
  es: { rule: romance(oneIfOne), categories: ['one', 'many', 'other'] },
  it: { rule: romance(oneIfOne), categories: ['one', 'many', 'other'] },
  fr: { rule: romance(oneIfZeroOrOne), categories: ['one', 'many', 'other'] },
  pt: { rule: romance(oneIfZeroOrOne), categories: ['one', 'many', 'other'] },
  hi: { rule: oneIfZeroOrOne, categories: ['one', 'other'] },
  bn: { rule: oneIfZeroOrOne, categories: ['one', 'other'] },
  ru: { rule: eastSlavic, categories: ['one', 'few', 'many', 'other'] },
  uk: { rule: eastSlavic, categories: ['one', 'few', 'many', 'other'] },
  pl: { rule: polish, categories: ['one', 'few', 'many', 'other'] },
  ar: { rule: arabic, categories: ['zero', 'one', 'two', 'few', 'many', 'other'] },
  ja: { rule: onlyOther, categories: ['other'] },
  ko: { rule: onlyOther, categories: ['other'] },
  zh: { rule: onlyOther, categories: ['other'] },
  th: { rule: onlyOther, categories: ['other'] },
  vi: { rule: onlyOther, categories: ['other'] },
  id: { rule: onlyOther, categories: ['other'] },
};

const ruleFor = (locale: string) => RULES[locale.split(/[-_]/)[0]?.toLowerCase() ?? ''] ?? EN;

/** The categories a translation of a plural key must provide for this language. */
export const pluralCategories = (locale: string): PluralCategory[] => [...ruleFor(locale).categories];

/** The category of a whole number. Fractions are `other` (no count in the copy is fractional). */
export const pluralOf = (locale: string, n: number): PluralCategory => (Number.isInteger(n) && n >= 0 ? ruleFor(locale).rule(n) : 'other');

/** Minimal Intl.PluralRules for i18next: `select` and `resolvedOptions().pluralCategories`, cardinal only. */
export class FallbackPluralRules {
  private readonly locale: string;
  constructor(locales?: string | string[]) {
    this.locale = (Array.isArray(locales) ? locales[0] : locales) ?? 'en';
  }
  select(n: number): PluralCategory {
    return pluralOf(this.locale, n);
  }
  resolvedOptions(): { locale: string; pluralCategories: PluralCategory[]; type: 'cardinal' } {
    return { locale: this.locale, pluralCategories: pluralCategories(this.locale), type: 'cardinal' };
  }
}

/** Puts FallbackPluralRules on Intl when the engine has none. Returns whether it did. */
export function installPluralRules(g: { Intl?: Record<string, unknown> } = globalThis as never): boolean {
  if (!g.Intl || typeof g.Intl.PluralRules === 'function') return false;
  g.Intl.PluralRules = FallbackPluralRules;
  return true;
}
