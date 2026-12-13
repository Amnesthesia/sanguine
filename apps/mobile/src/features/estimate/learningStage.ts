// The "learning your cycle" stage under the dial (P8-50). The two counts are the engine's own (the point the next-period confidence can first
// rise above low, and the point it can reach high), imported so the UI can never claim a stage the engine does not have.
import { NEXT_HIGH_MIN_CYCLES, NEXT_MEDIUM_MIN_CYCLES, type Prediction } from '@sanguine/engine';

export interface LearningStage { stage: 'learning' | 'sharper'; n: number; of: number }

/** `n` is the valid closed cycles the estimate used. None once she has the engine's top count (an import of six or more skips the stage), while estimates are paused, or before anything is logged. */
export function learningStage(p: Prediction | undefined, hasCycles: boolean): LearningStage | undefined {
  if (!p || !hasCycles || p.suspended || !p.nextPeriod) return undefined;
  const n = p.cycleLength.nCyclesUsed;
  if (n >= NEXT_HIGH_MIN_CYCLES) return undefined;
  return n < NEXT_MEDIUM_MIN_CYCLES ? { stage: 'learning', n, of: NEXT_MEDIUM_MIN_CYCLES } : { stage: 'sharper', n, of: NEXT_HIGH_MIN_CYCLES };
}
