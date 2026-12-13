// Progress of a long operation (P8-56): the stage it is in and, where known, how far through it is. Reporting never changes a result.
// Stage ids are mapped to words by the screen (copy `progress.stage.*`), so this file has no text.
export type ProgressFn = (stage: string, done?: number, total?: number) => void;

/** What a screen keeps of the last report. */
export interface ProgressState { stage: string; done?: number; total?: number }

/** A recorder for tests and screens: calls `set` with each report. */
export const toState = (set: (s: ProgressState) => void): ProgressFn => (stage, done, total) => set({ stage, ...(done !== undefined ? { done } : {}), ...(total !== undefined ? { total } : {}) });
