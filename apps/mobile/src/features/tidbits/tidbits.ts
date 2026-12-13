// "Did you know?" content (P8-55, D-NEW-P8-55): short sourced facts from copy/tidbits.en-AU.json. Regulated text: every entry traces to a source in
// that file's `sources`, carries an honest evidence grade, and the copy tests apply the forbidden-word list and the teen audit's fertility words to it.
import type { GuidePhase } from '@/features/guidance/guidance';
import content from '../../../../../copy/tidbits.en-AU.json';

export type TidbitGrade = 'strong' | 'some' | 'early';
export interface Tidbit {
  id: string;
  text: string;
  grade: TidbitGrade;
  source: string;
  teenSafe: boolean;
  phases?: readonly GuidePhase[];
  /** Life-state kinds in which the fact would be wrong or beside the point. */
  hideIn?: readonly string[];
}
export interface TidbitSource { id: string; citation: string; url?: string }

export const MAX_TIDBIT_LENGTH = 140;
export const TIDBITS = content.tidbits as unknown as readonly Tidbit[];
export const TIDBIT_SOURCES = content.sources as unknown as readonly TidbitSource[];
export const sourceOf = (t: Tidbit, sources: readonly TidbitSource[] = TIDBIT_SOURCES): TidbitSource | undefined => sources.find((s) => s.id === t.source);
