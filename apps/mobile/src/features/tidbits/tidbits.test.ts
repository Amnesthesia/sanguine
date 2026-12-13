// The content controls (P8-55, ER-NEW-P8-55): length, sources, grades, teen safety and the forbidden words. copy.test.ts also runs the forbidden-word list over this file.
import { describe, expect, it } from 'vitest';
import en from '../../../../../copy/en-AU.json';
import content from '../../../../../copy/tidbits.en-AU.json';
import { GUIDE_PHASES } from '@/features/guidance/guidance';
import { MAX_TIDBIT_LENGTH, TIDBIT_SOURCES, TIDBITS } from './tidbits';

// the teen audit's fertility words (features/teen/teenAudit.test.ts)
const FERTILITY = /fertil|ovulat|conce|pregnan|chance/i;
// PLAN.md §2.3 and §8.7, as copy.test.ts
const FORBIDDEN = [/\bsafe\b/i, /\bunsafe\b/i, /\b(un)?protected\b/i, /\bcontraception\b/i, /\bbirth control\b/i, /\bconcei\w*/i, /\bfertile today\b/i, /\bchance of pregnancy\b/i, /\brisks?\b/i, /\bdiagnosis\b/i, /\bPCOS\b/i, /\bendometriosis\b/i, /\bperimenopaus\w*/i, /\babnormal\b/i, /\bladies\b/i, /\bgirls?\b/i, /\bfeminine\b/i, /\bwomanhood\b/i, /\bshould\b/i, /\bnormal\b/i];
const ids = new Set(TIDBIT_SOURCES.map((s) => s.id));
const LIFE_STATE_KINDS = ['none', 'hormonal_contraception', 'post_contraception', 'pregnant', 'postpartum', 'perimenopause', 'known_irregular'];

describe('tidbit content', () => {
  it('has a set to draw from, with unique ids', () => {
    expect(TIDBITS.length).toBeGreaterThanOrEqual(30);
    expect(new Set(TIDBITS.map((t) => t.id)).size).toBe(TIDBITS.length);
  });
  it.each(TIDBITS.map((t) => [t.id, t] as const))('%s: within %i characters, a known source and grade, no forbidden word', (_id, t) => {
    expect(t.text.length).toBeLessThanOrEqual(MAX_TIDBIT_LENGTH);
    expect(ids.has(t.source)).toBe(true);
    expect(['strong', 'some', 'early']).toContain(t.grade);
    expect(typeof t.teenSafe).toBe('boolean');
    for (const re of FORBIDDEN) expect(t.text).not.toMatch(re);
    expect(t.text).not.toMatch(/\p{Extended_Pictographic}/u);
    for (const p of t.phases ?? []) expect(GUIDE_PHASES).toContain(p);
    for (const k of t.hideIn ?? []) expect(LIFE_STATE_KINDS).toContain(k);
  });
  it('every source has a citation, and an address that is https when it has one; every source is used', () => {
    for (const s of TIDBIT_SOURCES) {
      expect(s.citation.length).toBeGreaterThan(10);
      if (s.url) expect(s.url).toMatch(/^https:\/\//);
    }
    expect(TIDBIT_SOURCES.filter((s) => !TIDBITS.some((t) => t.source === s.id))).toEqual([]);
    expect(new Set(TIDBIT_SOURCES.map((s) => s.id)).size).toBe(TIDBIT_SOURCES.length);
  });
  it('a teen-safe tidbit and its source use no fertility word, and the teen set is not empty', () => {
    const teen = TIDBITS.filter((t) => t.teenSafe);
    expect(teen.length).toBeGreaterThanOrEqual(10);
    for (const t of teen) {
      expect(t.text, t.id).not.toMatch(FERTILITY);
      expect(TIDBIT_SOURCES.find((s) => s.id === t.source)?.citation, t.id).not.toMatch(FERTILITY);
      expect(t.phases ?? [], t.id).not.toContain('ovulatory'); // teens never reach the ovulatory phase
    }
  });
  it('a tidbit that names ovulation or the fertile window is not teen-safe', () => {
    for (const t of TIDBITS.filter((x) => FERTILITY.test(x.text))) expect(t.teenSafe, t.id).toBe(false);
  });
  it('is the file the app reads', () => expect(TIDBITS).toEqual(content.tidbits));
  it('the grade words come from the guidance evidence copy', () => {
    for (const g of ['strong', 'some', 'early'] as const) expect(en.guidance.evidence[g]).toBeTruthy();
  });
});
