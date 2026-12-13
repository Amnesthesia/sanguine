import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { TRANSLATABLE } from '../apps/mobile/src/i18n/languages';

const files = readdirSync(__dirname).filter((f) => f.endsWith('.json'));
const load = (f: string) => JSON.parse(readFileSync(join(__dirname, f), 'utf8'));

/** PLAN.md §2.3 and §8.7 forbidden words. */
const FORBIDDEN: Array<[string, RegExp]> = [
  ['safe', /\bsafe\b/i], ['unsafe', /\bunsafe\b/i], ['protected', /\b(un)?protected\b/i],
  ['contraception', /\bcontraception\b/i], ['birth control', /\bbirth control\b/i], ['conceive', /\bconcei\w*/i],
  ['fertile today', /\bfertile today\b/i], ['chance of pregnancy', /\bchance of pregnancy\b/i],
  ['risk', /\brisks?\b/i], ['diagnosis', /\bdiagnosis\b/i], ['PCOS', /\bPCOS\b/i], ['endometriosis', /\bendometriosis\b/i],
  ['perimenopause', /\bperimenopaus\w*/i], ['abnormal', /\babnormal\b/i],
  ['ladies', /\bladies\b/i], ['girls', /\bgirls?\b/i], ['feminine', /\bfeminine\b/i], ['womanhood', /\bwomanhood\b/i],
  ['should', /\bshould\b/i], ['normal', /\bnormal\b/i],
];
/**
 * The same list in each translated language: copy/forbidden/<tag>.json (D-164, D-165). `wholeWords` wraps each pattern so it matches
 * only a whole word (languages written with spaces); `optionWords` may appear in the life-state labels she picks.
 */
interface LocalList { wholeWords: boolean; words: Array<{ name: string; pattern: string }>; optionWords?: string[] }
const word = (w: string, whole: boolean) => new RegExp(whole ? `(?<!\\p{L})(?:${w})(?!\\p{L})` : w, 'iu');
const listDir = join(__dirname, 'forbidden');
const LISTS: Record<string, LocalList> = Object.fromEntries(readdirSync(listDir).filter((f) => f.endsWith('.json')).map((f) => [f, JSON.parse(readFileSync(join(listDir, f), 'utf8')) as LocalList]));
const FORBIDDEN_BY_FILE: Record<string, Array<[string, RegExp]>> = Object.fromEntries(Object.entries(LISTS).map(([f, l]) => [f, l.words.map((w) => [w.name, word(w.pattern, l.wholeWords)] as [string, RegExp])]));
/** Category labels the user picks for themselves (life-state options) may name the state. Nothing else may. */
const OPTION_LABELS = ['onboarding.s4.options.', 'settings.lifeState.options.'];
const ALLOWED: Record<string, string[]> = { 'en-AU.json': OPTION_LABELS, ...Object.fromEntries(Object.keys(LISTS).map((f) => [f, OPTION_LABELS])) };
const ALLOWED_WORDS = ['contraception', 'perimenopause', ...Object.values(LISTS).flatMap((l) => l.optionWords ?? [])];
/** Translation files: every copy/<tag>.json for a language in the registry. */
const TRANSLATED = files.filter((f) => TRANSLATABLE.some((l) => `${l.tag}.json` === f));

function strings(node: unknown, path = ''): Array<[string, string]> {
  if (typeof node === 'string') return [[path, node]];
  if (Array.isArray(node)) return node.flatMap((v, i) => strings(v, `${path}[${i}]`));
  if (node && typeof node === 'object')
    return Object.entries(node).flatMap(([k, v]) => (k.startsWith('_') ? [] : strings(v, path ? `${path}.${k}` : k)));
  return [];
}

function violations(file: string, json: unknown): string[] {
  const out: string[] = [];
  for (const [path, text] of strings(json)) {
    const exempt = (ALLOWED[file] ?? []).some((p) => path.startsWith(p));
    for (const [name, re] of [...FORBIDDEN, ...(FORBIDDEN_BY_FILE[file] ?? [])]) {
      if (re.test(text) && !(exempt && ALLOWED_WORDS.includes(name))) out.push(`${file}:${path} contains "${name}"`);
    }
  }
  return out;
}

describe('forbidden-word list (PLAN.md §2.3, §8.7)', () => {
  it('there are copy files to check', () => expect(files.length).toBeGreaterThanOrEqual(5));
  for (const f of files) it(`${f} has no forbidden word`, () => expect(violations(f, load(f))).toEqual([]));
  it('the checker catches violations', () => {
    expect(violations('x.json', { a: 'This day is safe.' })).toHaveLength(1);
    expect(violations('x.json', { a: 'Not a contraception tool' })).toHaveLength(1);
    expect(violations('x.json', { a: 'You should rest' })).toHaveLength(1);
    expect(violations('en-AU.json', { onboarding: { s4: { options: { h: 'Hormonal contraception' } } } })).toEqual([]);
    expect(violations('en-AU.json', { elsewhere: 'Hormonal contraception' })).toHaveLength(1);
  });
  it('each translation has its own forbidden-word list', () => {
    expect(TRANSLATED.length).toBeGreaterThan(0);
    for (const f of TRANSLATED) expect(LISTS[f]?.words.length ?? 0, `copy/forbidden/${f} is missing or empty`).toBeGreaterThanOrEqual(10);
  });
  it('the Swedish list matches whole words only', () => {
    expect(violations('sv.json', { a: 'Det här är säkert.' })).toHaveLength(1);
    expect(violations('sv.json', { a: 'Du bör vila.' })).toHaveLength(1);
    expect(violations('sv.json', { a: 'Det finns risker.' })).toHaveLength(1);
    expect(violations('sv.json', { a: 'Spara en säkerhetskopia. Börja om.' })).toEqual([]);
    expect(violations('sv.json', { onboarding: { s4: { options: { h: 'Hormonellt preventivmedel' } } } })).toEqual([]);
    expect(violations('sv.json', { elsewhere: 'Hormonellt preventivmedel' })).toHaveLength(1);
  });
  it('life-state exemption does not cover any other forbidden word', () => {
    expect(violations('en-AU.json', { onboarding: { s4: { options: { h: 'safe days' } } } })).toHaveLength(1);
  });
});

describe('fixed regulatory wording (§2.3)', () => {
  const legal = load('legal.en-AU.json');
  it('store listing first paragraph', () =>
    expect(legal.storeFirstParagraph).toBe('Sanguine helps you track and understand your menstrual cycle. It is not a contraceptive and is not a medical device.'));
  it('onboarding purpose', () =>
    expect(legal.onboardingPurpose).toBe('Sanguine estimates when your next period and your ovulation are likely, using what you log. Estimates are ranges, not promises.'));
  it('fertility estimate card', () =>
    expect(legal.estimateCard).toBe('Estimated ovulation around {point} (range {lo}–{hi}). This is for understanding your cycle. Do not use it to prevent pregnancy.'));
  it('about disclaimer', () =>
    expect(legal.aboutDisclaimer).toBe('Sanguine does not diagnose, screen for or treat any condition. If you are worried about your health, talk to a health professional.'));
  it('onboarding step 1 carries the purpose and non-medical statement', () => {
    const s1 = load('en-AU.json').onboarding.s1.body as string;
    expect(s1).toContain(legal.onboardingPurpose);
    expect(s1).toContain(legal.notMedicalDevice);
  });
  it('privacy step uses the three fixed sentences', () =>
    expect(load('en-AU.json').onboarding.s5.title).toBe('Your data stays with you'));
});

describe('health flag copy (§4.10, §11.2)', () => {
  const flags = load('flags.en-AU.json');
  const bodies = Object.entries(flags).filter(([, v]) => typeof v === 'object' && v && 'body' in (v as object)) as Array<[string, { body: string; insightOnly?: boolean }]>;
  it('has a body for every flag', () =>
    expect(bodies.map(([k]) => k).sort()).toEqual(['heavy', 'intermenstrual', 'long', 'longSingle', 'missed', 'missedFrom40', 'prolonged', 'shortLuteal', 'short', 'variability'].sort()));
  for (const [k, v] of bodies) {
    if (v.insightOnly) continue;
    it(`${k} points to a doctor`, () => expect(v.body).toMatch(/doctor/));
  }
});

describe('symptom catalogue (§11.1)', () => {
  const { symptoms } = load('symptoms.json') as { symptoms: Array<{ code: string; label: string; defaultVisible: boolean; affectsPrediction: boolean }> };
  it('has 46 unique codes', () => {
    expect(symptoms).toHaveLength(46);
    expect(new Set(symptoms.map((s) => s.code)).size).toBe(46);
  });
  it('shows exactly the 8 default symptoms', () =>
    expect(symptoms.filter((s) => s.defaultVisible).map((s) => s.code)).toEqual(['cramps', 'headache', 'bloating', 'breast_tenderness', 'mood_low', 'acne', 'fatigue', 'midcycle_spotting']));
  it('no symptom affects a prediction', () => expect(symptoms.every((s) => s.affectsPrediction === false)).toBe(true));
});

describe('placeholders', () => {
  it('every {placeholder} is a simple identifier', () => {
    for (const f of files)
      for (const [path, t] of strings(load(f)))
        for (const m of t.matchAll(/\{([^}]*)\}/g)) expect(m[1], `${f}:${path}`).toMatch(/^[a-zA-Z0-9]+$/);
  });
});

describe('plain language (P8-26, D-132)', () => {
  const all = files.flatMap((f) => strings(load(f)).map(([path, text]) => [`${f}:${path}`, text] as const));
  it('no fractions or codes such as "2/3" in user-facing text', () =>
    expect(all.filter(([, t]) => /\{\w+\}\s*\/\s*\d|(^|[\s(])\d\/\d([\s).,]|$)/.test(t)).map(([k]) => k)).toEqual([]));
  it('"calendar" is not used as the name of an estimation method', () =>
    expect(all.filter(([, t]) => /\bcalendar (only|estimate|method|basis)\b|\bovulation: calendar\b/i.test(t)).map(([k]) => k)).toEqual([]));
  it('confidence uses one vocabulary: Confident, Fair estimate, Rough estimate', () =>
    expect(all.filter(([, t]) => /\b(high|medium|low) confidence\b/i.test(t)).map(([k]) => k)).toEqual([]));
  it('every confidence label is the How-screen word', () => {
    const en = load('en-AU.json');
    const how = en.settings.how.confidence as Record<'high' | 'medium' | 'low', { word: string }>;
    for (const k of ['high', 'medium', 'low'] as const) {
      const word = how[k].word.toLowerCase();
      expect(en.confidence[k], `confidence.${k}`).toBe(word);
      expect(en.calendar.list.confidence[k], `calendar.list.confidence.${k}`).toBe(word);
      expect(String(en.estimates.how.confidence[k]).toLowerCase(), `estimates.how.confidence.${k}`).toBe(word);
    }
    expect(en.estimates.how.confidence.high).toBe('Confident');
  });
  it('the calendar legend names the estimates as the frames do', () => {
    const l = load('en-AU.json').calendar.legend;
    expect([l.predicted, l.fertile, l.ovulation]).toEqual(['Period, estimate', 'Fertile window, estimate', 'Ovulation, estimate']);
  });
  it('About describes the fertile window as a band, not an underline', () =>
    expect(load('about.en-AU.json').howToRead).not.toMatch(/underline/i));
  it('has one-day range sentences that name the date once, without "around"', () => {
    const e = load('en-AU.json').estimates;
    for (const [k, v] of [['periodEnd.lineOne', e.periodEnd.lineOne], ['nextPeriod.lineOne', e.nextPeriod.lineOne], ['ovulation.lineOne', e.ovulation.lineOne], ['ovulation.linePastOne', e.ovulation.linePastOne]] as const) {
      expect(v, k).toMatch(/\{point\}/);
      expect(v, k).not.toMatch(/around|\{range\}/);
    }
  });
});

describe('policies use the same word list (P0-10)', () => {
  // The two published policies (site/ and the app's About screen) are complete; the DPIA stays an internal draft.
  for (const [f, published] of [['privacy-policy.md', true], ['consumer-health-data-policy.md', true], ['dpia.md', false]] as const) {
    const text = readFileSync(join(__dirname, '..', 'docs', f), 'utf8');
    it(`${f} has no forbidden word and is ${published ? 'complete' : 'marked DRAFT'}`, () => {
      if (published) expect(text).not.toMatch(/DRAFT|TBD/);
      else expect(text.startsWith('DRAFT, not legal advice')).toBe(true);
      expect(violations('doc', { text })).toEqual([]);
    });
  }
});

describe('phase reminders (D-152)', () => {
  const en = load('en-AU.json');
  const phases = ['follicularEarly', 'follicularLate', 'lutealEarly', 'lutealLate'];
  const texts = [
    ...phases.map((e) => en.notifications.body[e] as string),
    ...phases.map((e) => en.settings.notifications.event[e] as string),
    ...phases.map((e) => en.settings.notifications.eventLabel[e] as string),
    en.notifications.discreetBody.phase as string,
  ];
  it('every phase has a notification text, a rule noun and a chip label', () => expect(texts.every((t) => typeof t === 'string' && t.length > 0)).toBe(true));
  // teen mode keeps phase reminders, and ovulation and the fertile window are hidden there (§8.6)
  it('never names ovulation or the fertile window', () => expect(texts.filter((t) => /ovulat|fertil/i.test(t))).toEqual([]));
  it('is a check-in, not advice or a verdict', () => expect(texts.filter((t) => /\bshould\b|\bnormal\b/i.test(t))).toEqual([]));
  it('the discreet phase text carries no health word', () => expect(en.notifications.discreetBody.phase).not.toMatch(/period|phase|cycle|follic|luteal|ovulat|fertil/i));
});
