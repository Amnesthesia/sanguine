import { describe, expect, it } from 'vitest';
import { directionOf, languageOf, languageOptions, pickTranslated, resolveLanguage, REVIEWED, SOURCE, TARGET_LANGUAGES, TEST_LANGUAGES, TRANSLATABLE } from './languages';

describe('language registry (D-164)', () => {
  it('has 20 target languages, Swedish as the test language, and no duplicates', () => {
    expect(TARGET_LANGUAGES).toHaveLength(20);
    expect(TEST_LANGUAGES.map((l) => l.tag)).toEqual(['sv']);
    const tags = [SOURCE.tag, ...TRANSLATABLE.map((l) => l.tag)];
    expect(new Set(tags).size).toBe(tags.length);
  });
  it('every tag is a valid locale for Intl', () => {
    for (const l of TRANSLATABLE) expect(Intl.DateTimeFormat.supportedLocalesOf([l.tag]), l.tag).toHaveLength(1);
  });
  it('marks Arabic right-to-left and the rest left-to-right', () => {
    expect(TRANSLATABLE.filter((l) => l.dir === 'rtl').map((l) => l.tag)).toEqual(['ar']);
    expect(directionOf('ar')).toBe('rtl');
    expect(directionOf('sv')).toBe('ltr');
    expect(directionOf('xx')).toBe('ltr');
  });
  it('no translation is reviewed yet', () => expect(REVIEWED.size).toBe(0));
  it('names languages in themselves', () => {
    expect(languageOf('sv')?.name).toBe('Svenska');
    expect(languageOf('en')?.name).toBe('English');
    expect(languageOf('xx')).toBeUndefined();
  });
});

describe('pickTranslated', () => {
  const have = ['de', 'pt-BR', 'zh-Hans', 'zh-Hant'];
  it("uses an exact tag, then the bare language, in the user's order", () => {
    expect(pickTranslated(['pt-BR'], have)).toBe('pt-BR');
    expect(pickTranslated(['de-AT'], have)).toBe('de');
    expect(pickTranslated(['fr-FR', 'de-DE'], have)).toBe('de');
    expect(pickTranslated(['de_CH'], have)).toBe('de');
  });
  it('maps Chinese by script, then by region', () => {
    expect(pickTranslated(['zh-Hans-CN'], have)).toBe('zh-Hans');
    expect(pickTranslated(['zh-Hant-HK'], have)).toBe('zh-Hant');
    expect(pickTranslated(['zh-TW'], have)).toBe('zh-Hant');
    expect(pickTranslated(['zh-HK'], have)).toBe('zh-Hant');
    expect(pickTranslated(['zh-CN'], have)).toBe('zh-Hans');
    expect(pickTranslated(['zh'], have)).toBe('zh-Hans');
  });
  it('does not stretch pt-PT to pt-BR and returns null when nothing matches', () => {
    expect(pickTranslated(['pt-PT'], have)).toBeNull();
    expect(pickTranslated(['en-US'], have)).toBeNull();
    expect(pickTranslated(['de'], [])).toBeNull();
  });
});

describe('resolveLanguage', () => {
  const available = ['en', 'sv'];
  it('keeps an explicit choice that has copy, and English for one that has none', () => {
    expect(resolveLanguage('sv', ['en-AU'], available)).toBe('sv');
    expect(resolveLanguage('en', ['sv-SE'], available)).toBe('en');
    expect(resolveLanguage('pl', ['pl-PL'], available)).toBe('en');
  });
  it('follows the phone into any offered language, drafts included (owner, D-166)', () => {
    expect(resolveLanguage('system', ['sv-SE'], available)).toBe('sv');
    expect(resolveLanguage('system', ['de-DE', 'sv-SE'], available)).toBe('sv');
    expect(resolveLanguage('system', ['en-GB'], available)).toBe('en');
    expect(resolveLanguage('system', ['pl-PL'], available)).toBe('en');
  });
  it('does not pick a hidden draft or a right-to-left language before its layout works', () => {
    expect(resolveLanguage('system', ['sv-SE'], available, false, false)).toBe('en');
    expect(resolveLanguage('system', ['ar-EG'], ['en', 'ar'])).toBe('en');
  });
});

describe('languageOptions', () => {
  it('lists English first, then each language with copy, drafts marked', () => {
    expect(languageOptions(['en', 'sv'], true)).toEqual([{ tag: 'en', name: 'English', draft: false }, { tag: 'sv', name: 'Svenska', draft: true }]);
  });
  it('hides drafts when drafts are switched off', () => expect(languageOptions(['en', 'sv'], false)).toEqual([{ tag: 'en', name: 'English', draft: false }]));
  it('leaves Arabic out until right-to-left layout works', () => {
    expect(languageOptions(['en', 'ar', 'sv'], true).map((o) => o.tag)).toEqual(['en', 'sv']);
    expect(languageOptions(['en', 'ar'], true, true).map((o) => o.tag)).toEqual(['en', 'ar']);
    expect(resolveLanguage('ar', ['ar-EG'], ['en', 'ar'])).toBe('en');
  });
  it('ignores a file for a language outside the registry', () => expect(languageOptions(['en', 'xx'], true).map((o) => o.tag)).toEqual(['en']));
});
