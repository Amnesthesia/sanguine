// What a screen keeps of an operation's progress reports (P8-56): the last stage, and whether the work has finished.
import { useMemo, useState } from 'react';
import { type ProgressFn, type ProgressState, toState } from '@/data/progress';

export function useProgress() {
  const [state, setState] = useState<ProgressState | undefined>();
  return useMemo(() => ({
    state,
    complete: state?.stage === 'done',
    /** Pass to the operation's `onProgress`. */
    report: toState(setState) as ProgressFn,
    finish: () => setState({ stage: 'done' }),
    reset: () => setState(undefined),
  }), [state]);
}
