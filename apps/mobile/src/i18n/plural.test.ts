import { describe, expect, it } from 'vitest';
import { TRANSLATABLE } from './languages';
import { FallbackPluralRules, installPluralRules, pluralCategories, pluralOf } from './plural';

const TAGS = ['en', ...TRANSLATABLE.map((l) => l.tag)];
const SAMPLES = [...Array.from({ length: 250 }, (_, i) => i), 1000, 1001, 1011, 1021, 1_000_000, 2_000_000, 1_000_001];

describe('fallback plural rules (D-164)', () => {
  it('cover every language in the registry', () => {
    for (const tag of TAGS) expect(pluralCategories(tag).length, tag).toBeGreaterThan(0);
  });
  it.each(TAGS)('match ICU for whole numbers in %s', (tag) => {
    const icu = new Intl.PluralRules(tag);
    expect([...pluralCategories(tag)].sort()).toEqual([...icu.resolvedOptions().pluralCategories].sort());
    for (const n of SAMPLES) expect(pluralOf(tag, n), `${tag} ${n}`).toBe(icu.select(n));
  });
  it('acts as Intl.PluralRules for i18next', () => {
    const r = new FallbackPluralRules('pl');
    expect([r.select(1), r.select(3), r.select(5), r.select(22), r.select(112)]).toEqual(['one', 'few', 'many', 'few', 'many']);
    expect(r.resolvedOptions().pluralCategories).toEqual(['one', 'few', 'many', 'other']);
  });
  it('is installed only where the engine has none', () => {
    const native = { Intl: { PluralRules: Intl.PluralRules } as Record<string, unknown> };
    expect(installPluralRules(native)).toBe(false);
    expect(native.Intl.PluralRules).toBe(Intl.PluralRules);
    const hermes = { Intl: {} as Record<string, unknown> };
    expect(installPluralRules(hermes)).toBe(true);
    expect(hermes.Intl.PluralRules).toBe(FallbackPluralRules);
  });
});
