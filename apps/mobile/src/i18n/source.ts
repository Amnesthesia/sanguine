// The English (en-AU) copy tree as the app loads it and the translation pipeline exports it (tools/ci/i18n.ts):
// one builder for both, so a translator sees exactly the strings the app shows. Plain JSON imports only (no `@/` aliases),
// because the Node pipeline imports this file too.
import about from '../../../../copy/about.en-AU.json';
import enAU from '../../../../copy/en-AU.json';
import flags from '../../../../copy/flags.en-AU.json';
import glossary from '../../../../copy/glossary.en-AU.json';
import legal from '../../../../copy/legal.en-AU.json';
import symptoms from '../../../../copy/symptoms.json';

/** A glossary term as an i18n key: "fertile window" is `glossary.fertile_window`. */
export const glossaryKey = (term: string): string => term.replace(/ /g, '_');

export function sourceTree(): Record<string, unknown> {
  return {
    ...enAU,
    legal,
    flags,
    symptom: Object.fromEntries(symptoms.symptoms.map((s) => [s.code, s.label])),
    // Settings > About and How: the explanatory text is translated; citations and licence names are not (they name publications and software)
    aboutPage: { howToRead: about.howToRead, sourceUse: about.sources.map((s) => s.use) },
    glossary: Object.fromEntries(Object.entries(glossary.terms).map(([term, def]) => [glossaryKey(term), { term, def }])),
  };
}
