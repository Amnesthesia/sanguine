import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import i18n from '../../apps/mobile/src/i18n';
import { TRANSLATIONS } from '../../apps/mobile/src/i18n/translations';
import { copyFileRows, CSV_PATH, extractRows, INDEX_PATH, isDraft, renderLocaleCsv, renderTranslationsIndex, flatten, isRegulatory, parseCsv, pluralBases, renderSourceCsv, sourceTree, targetRows, toCsv, unflatten, validateTranslation } from './i18n';

describe('translation pipeline (PLAN.md §6.4)', () => {
  const good = (locale = 'en', draft = false) => targetRows(locale, draft).map(([key, text]) => ({ key, translation: text }));
  it('the source tree is exactly what the app loads for en-AU', () => {
    expect(JSON.parse(JSON.stringify(sourceTree()))).toEqual(JSON.parse(JSON.stringify(i18n.getResourceBundle('en-AU', 'translation'))));
  });
  it('flatten and unflatten round-trip, including arrays', () => {
    const tree = { a: { b: 'x', c: ['one', 'two'] }, d: 'y' };
    expect(unflatten(flatten(tree))).toEqual(tree);
    expect(flatten(sourceTree()).length).toBeGreaterThan(400);
    expect(flatten(unflatten(flatten(sourceTree())))).toEqual(flatten(sourceTree()));
  });
  it('marks the fixed regulatory wording and the health flags', () => {
    expect(isRegulatory('legal.storeFirstParagraph')).toBe(true);
    expect(isRegulatory('flags.long.body')).toBe(true);
    expect(isRegulatory('tabs.today')).toBe(false);
    const rows = extractRows();
    expect(rows.filter((r) => r.regulatory).length).toBeGreaterThan(10);
  });
  it('csv round-trips commas, quotes and newlines', () => {
    const rows = [{ key: 'a', text: 'He said "hi", twice\nand left' }, { key: 'b', text: 'plain' }];
    expect(parseCsv(toCsv(rows, ['key', 'text']))).toEqual(rows);
  });
  it('the exported csv is current (run `pnpm i18n:extract`)', () => expect(readFileSync(CSV_PATH, 'utf8')).toBe(renderSourceCsv()));
  describe('validateTranslation', () => {
    it('accepts a complete translation', () => expect(validateTranslation(good())).toEqual([]));
    it('reports a missing key, an unknown key and an empty translation', () => {
      const rows = good().slice(1);
      rows.push({ key: 'nope.nothing', translation: 'x' });
      rows[0] = { key: rows[0]?.key as string, translation: ' ' };
      const errs = validateTranslation(rows);
      expect(errs.some((e) => e.endsWith('missing'))).toBe(true);
      expect(errs).toContain('nope.nothing: not a key of the source');
      expect(errs.some((e) => e.endsWith(': empty'))).toBe(true);
    });
    it('reports changed placeholders and over-long text', () => {
      const rows = good().map((r) => (r.key === 'today.periodLikely' ? { ...r, translation: 'Periode in {a}–{b} Tagen' } : r.key === 'tabs.today' ? { ...r, translation: 'x'.repeat(80) } : r));
      const errs = validateTranslation(rows);
      expect(errs.some((e) => e.startsWith('today.periodLikely: placeholders'))).toBe(true);
      expect(errs.some((e) => e.startsWith('tabs.today: longer'))).toBe(true);
    });
  });
  describe('plural forms and drafts (D-164)', () => {
    it('finds the plural groups of the source', () => {
      const bases = pluralBases(flatten(sourceTree()).map(([k]) => k));
      expect(bases.has('settings.summary.symptomsN')).toBe(true);
      expect(bases.has('settings.summary')).toBe(false);
    });
    it('asks each language for its own plural categories', () => {
      const keys = (l: string) => targetRows(l).map(([k]) => k).filter((k) => k.startsWith('settings.summary.symptomsN'));
      expect(keys('sv')).toEqual(['settings.summary.symptomsN_one', 'settings.summary.symptomsN_other']);
      expect(keys('pl')).toEqual(['settings.summary.symptomsN_one', 'settings.summary.symptomsN_few', 'settings.summary.symptomsN_many', 'settings.summary.symptomsN_other']);
      expect(keys('ja')).toEqual(['settings.summary.symptomsN_other']);
      expect(keys('ar')).toHaveLength(6);
      expect(validateTranslation(good('pl'), 'pl')).toEqual([]);
      expect(validateTranslation(good('en'), 'pl').some((e) => e === 'settings.summary.symptomsN_few: missing')).toBe(true);
    });
    it('lets a plural form name {count} where the English form does not, and nothing else', () => {
      const key = 'estimates.how.periodEndLengths_one';
      const withCount = good('uk').map((r) => (r.key === key ? { key, translation: 'Останні менструації ({count}): {list}.' } : r));
      expect(validateTranslation(withCount, 'uk')).toEqual([]);
      const withOther = good('uk').map((r) => (r.key === key ? { key, translation: '{n}: {list}.' } : r));
      expect(validateTranslation(withOther, 'uk')).toEqual([`${key}: placeholders {list,n} differ from {list}`]);
    });
    it('a draft leaves the regulatory rows to English; a reviewed file must have them', () => {
      expect(targetRows('sv', true).some(([k]) => isRegulatory(k))).toBe(false);
      expect(validateTranslation(good('sv', true), 'sv', { draft: true })).toEqual([]);
      expect(validateTranslation(good('sv', false), 'sv', { draft: true }).some((e) => e.endsWith('regulatory wording stays in English in a draft'))).toBe(true);
      expect(validateTranslation(good('sv', true), 'sv').some((e) => e === 'legal.estimateCard: missing')).toBe(true);
    });
    it('never asks for the brand taglines', () => {
      expect(targetRows('sv').some(([k]) => k.startsWith('app.taglines'))).toBe(false);
      expect(validateTranslation([...good(), { key: 'app.taglines.0', translation: 'x' }])).toContain('app.taglines.0: brand copy stays in English');
    });
    it("the translator's sheet spells out the plural forms", () => expect(renderLocaleCsv('ru')).toContain('settings.summary.symptomsN_few,'));
    it.each(Object.keys(TRANSLATIONS))('copy/%s.json passes the checks', (locale) => expect(validateTranslation(copyFileRows(locale), locale, { draft: isDraft(locale) })).toEqual([]));
    // The launcher label of the discreet icon is fixed as "Notes" in the native build, so the text describing it names it the same way (D-165).
    it.each(Object.keys(TRANSLATIONS))('copy/%s.json names the discreet icon "Notes"', (locale) => {
      const rows = new Map(copyFileRows(locale).map((r) => [r.key, r.translation]));
      for (const key of ['settings.privacy.discreetIconDesc', 'settings.privacy.discreetIconDescAndroid']) expect(rows.get(key)).toContain('Notes');
    });
  });
  describe('translations index', () => {
    it('lists nothing while no translated file exists, and one loader per file that does', () => {
      expect(renderTranslationsIndex(() => false)).toContain('export const TRANSLATIONS: Record<string, () => Promise<Tree>> = { };');
      const out = renderTranslationsIndex((l) => l === 'de' || l === 'pt-BR');
      expect(out).toContain("  'de': () => import('../../../../copy/de.json').then(load),\n  'pt-BR': () => import('../../../../copy/pt-BR.json').then(load),");
    });
    it('the generated file is current (run `pnpm i18n:index`)', () => expect(readFileSync(INDEX_PATH, 'utf8')).toBe(renderTranslationsIndex()));
  });
});
