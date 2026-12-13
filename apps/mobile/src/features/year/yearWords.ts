// The words of each year-in-review page (P8-59): one place, so the page, its spoken summary and a later share action (D-NEW-P8-59: sharing waits
// for the owner) all read the same lines. Past tense and her own logs (D-087); the accuracy lines are the Insights ones.
import type { YearPage } from './yearModel';
import { formatDay } from '@/ui/format';

type Tr = (key: string, params?: Record<string, unknown>) => string;
export interface PageWords {
  /** The numeral or short phrase that leads the page, when it has one. */
  big?: string;
  title?: string;
  lines: string[];
  caption?: string;
}

export function pageWords(page: YearPage, year: number, tr: Tr): PageWords {
  switch (page.kind) {
    case 'cycles': return { big: String(page.n), lines: [tr('year.cycles', { count: page.n, n: page.n, year })], ...(page.n < 3 ? { caption: tr('year.cyclesFew') } : {}) };
    case 'length': return { big: String(page.median), lines: [tr('year.length', { median: page.median }), ...(page.min === page.max ? [] : [tr('year.lengthRange', { min: page.min, max: page.max })])], caption: tr('year.lengthCaption') };
    case 'period': return { big: String(page.median), lines: [tr('year.period', { median: page.median })], caption: tr('year.periodCaption') };
    case 'accuracy': return {
      title: tr('year.accuracyTitle'), lines: [tr('insights.accuracy.summary', { hits: page.hits, total: page.total }), tr('insights.accuracy.averageMiss', { days: page.missDays })],
      caption: tr('insights.accuracy.explain'),
    };
    case 'symptoms': return {
      title: tr('year.symptomsTitle'),
      lines: page.items.map((i) => (i.part ? tr('year.symptomLinePart', { name: tr(`symptom.${i.code}`), days: i.days, part: tr(`year.part.${i.part}`) }) : tr('year.symptomLine', { name: tr(`symptom.${i.code}`), days: i.days }))),
      caption: tr('year.symptomsCaption'),
    };
    case 'energy': return { title: tr('year.energyTitle'), lines: page.parts.map((p) => tr('year.energyLine', { part: tr(`year.partName.${p.part}`), mean: p.mean })), caption: tr('year.energyCaption') };
    case 'life': return {
      title: tr('year.lifeTitle'),
      lines: page.items.map((i) => tr(i.change === 'set' ? 'year.lifeSet' : 'year.lifeEnded', { date: formatDay(i.date), state: tr(`settings.lifeState.options.${i.state}`) })),
    };
  }
}

/** What a screen reader says for a page: the whole page as one sentence group. */
export const spokenPage = (w: PageWords): string => [w.title, ...w.lines, w.caption].filter(Boolean).join('. ');
