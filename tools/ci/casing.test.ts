// Two modules whose import paths differ only in letter case (LearningStage.tsx beside learningStage.ts) are one file to macOS's
// default file system: an import of either can resolve to the other, and a bundle built on a Mac then renders `undefined`.
// CI runs on Linux, where both resolve correctly, so nothing else catches it.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

/** Import paths (extension removed) that are spelled more than one way. */
function collisions(files: string[]): string[] {
  const seen = new Map<string, Set<string>>();
  for (const f of files) {
    const path = f.replace(/\.(tsx?|jsx?|json)$/, '');
    const key = path.toLowerCase();
    seen.set(key, (seen.get(key) ?? new Set()).add(path));
  }
  return [...seen.values()].filter((s) => s.size > 1).map((s) => [...s].sort().join(' vs '));
}

it('no two tracked modules have import paths that differ only in letter case', () => {
  expect(collisions(['a/LearningStage.tsx', 'a/learningStage.ts'])).toEqual(['a/LearningStage vs a/learningStage']);
  const root = fileURLToPath(new URL('../..', import.meta.url));
  const tracked = execFileSync('git', ['ls-files', 'apps', 'packages', 'tools', 'copy'], { cwd: root, encoding: 'utf8' }).split('\n');
  expect(collisions(tracked)).toEqual([]);
});
