import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import i18n, { availableLanguages, currentLanguage, SOURCE_CODE, setLanguage } from './index';

describe('i18n', () => {
  it('resolves nested keys and interpolates {placeholders}', () => {
    expect(i18n.t('tabs.today')).toBe('Today');
    expect(i18n.t('today.periodLikely', { lo: 3, hi: 8 })).toBe('Period likely in 3–8 days');
    expect(i18n.t('legal.estimateCard', { point: '14 Nov', lo: '12 Nov', hi: '17 Nov' })).toBe(
      'Estimated ovulation around 14 Nov (range 12 Nov–17 Nov). This is for understanding your cycle. Do not use it to prevent pregnancy.',
    );
    expect(i18n.t('symptom.breast_tenderness')).toBe('Breast tenderness');
  });
  it('every key used by the UI exists (no key echoes back)', () => {
    for (const k of ['common.done', 'log.flowLevels.medium', 'onboarding.s1.title', 'settings.about.title', 'flags.long.body', 'settings.language.title', 'aboutPage.howToRead', 'glossary.fertile_window.term', 'widget.noCycle']) expect(i18n.t(k)).not.toBe(k);
  });
  it('picks the singular or plural English by count', () => {
    expect(i18n.t('settings.summary.symptomsN', { count: 1, n: 1 })).toBe('1 symptom');
    expect(i18n.t('settings.summary.symptomsN', { count: 8, n: 8 })).toBe('8 symptoms');
    expect(i18n.t('settings.notifications.ruleBefore', { count: 1, n: 1, event: 'period' })).toBe('1 day before the period');
    expect(i18n.t('settings.notifications.ruleBefore', { count: 3, n: 3, event: 'period' })).toBe('3 days before the period');
  });
});

describe('switching language (D-164)', () => {
  afterEach(async () => {
    i18n.removeResourceBundle('pl', 'translation');
    await setLanguage('en');
  });
  it('lists English and the files that exist, and goes back to the source for `en` or an unknown tag', async () => {
    expect(availableLanguages()[0]).toBe('en');
    await setLanguage('xx');
    expect(i18n.language).toBe(SOURCE_CODE);
    expect(currentLanguage()).toBe('en');
  });
  it('Swedish shows its own copy and plurals, and the regulatory wording in English', async () => {
    await setLanguage('sv');
    expect(currentLanguage()).toBe('sv');
    expect(i18n.t('tabs.today')).toBe('Idag');
    expect([i18n.t('insights.lengthDays', { count: 1, n: 1 }), i18n.t('insights.lengthDays', { count: 5, n: 5 })]).toEqual(['1 dag', '5 dagar']);
    expect(i18n.t('legal.estimateCard', { point: 'p', lo: 'a', hi: 'b' })).toContain('Do not use it to prevent pregnancy.');
    expect(i18n.t('flags.long.body')).toBe(i18n.getFixedT('en-AU')('flags.long.body'));
    expect(i18n.t('app.taglines', { returnObjects: true })).toEqual(i18n.getFixedT('en-AU')('app.taglines', { returnObjects: true }));
    expect(i18n.t('app.discreetName')).toBe('Notes'); // the launcher label the native build fixes
  });
  it('uses a language’s own plural forms and falls back to English for a missing key', async () => {
    i18n.addResourceBundle('pl', 'translation', { settings: { summary: { symptomsN_one: '{n} objaw', symptomsN_few: '{n} objawy', symptomsN_many: '{n} objawów', symptomsN_other: '{n} objawu' } } });
    await i18n.changeLanguage('pl');
    const n = (count: number) => i18n.t('settings.summary.symptomsN', { count, n: count });
    expect([n(1), n(3), n(5), n(22)]).toEqual(['1 objaw', '3 objawy', '5 objawów', '22 objawy']);
    expect(i18n.t('tabs.today')).toBe('Today');
  });
});

/** Every source key that exists only as `_one`/`_other` must be called with `count`, or i18next finds no key and shows the key. */
describe('plural keys are called with count', () => {
  const flat: string[] = [];
  const walk = (node: unknown, path: string): void => {
    if (typeof node === 'string') flat.push(path);
    else if (node && typeof node === 'object' && !Array.isArray(node)) for (const [k, v] of Object.entries(node)) walk(v, path ? `${path}.${k}` : k);
  };
  walk(i18n.getResourceBundle(SOURCE_CODE, 'translation'), '');
  const bases = flat.filter((k) => k.endsWith('_other')).map((k) => k.replace(/_other$/, '')).filter((b) => !flat.includes(b));
  const src = join(__dirname, '..');
  const files: string[] = [];
  const collect = (dir: string): void => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) collect(p);
      else if (/\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f)) files.push(p);
    }
  };
  collect(src);
  it('finds the plural keys', () => expect(bases.length).toBeGreaterThan(15));
  it.each(bases)('%s', (base) => {
    for (const f of files) {
      const text = readFileSync(f, 'utf8');
      // a call with no options, or options without `count`, fails; the options object runs to its first `})`
      for (const m of text.matchAll(new RegExp(`\\bt[r]?\\('${base.replace(/\./g, '\\.')}'(\\)|,\\s*\\{[\\s\\S]*?\\}\\s*\\))`, 'g'))) expect(m[1], `${f}: ${m[0]}`).toMatch(/\bcount\b/);
    }
  });
});
