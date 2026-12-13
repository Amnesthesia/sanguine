import { describe, expect, it } from 'vitest';
import { eligibleTidbits, hashString, pickTidbit } from './pickTidbit';
import type { Tidbit } from './tidbits';

const mk = (id: string, over: Partial<Tidbit> = {}): Tidbit => ({ id, text: id, grade: 'some', source: 's', teenSafe: true, ...over });
const POOL: Tidbit[] = [mk('a'), mk('b'), mk('c', { teenSafe: false }), mk('d', { phases: ['luteal'] }), mk('e', { phases: ['luteal', 'premenstrual'] }), mk('f', { hideIn: ['pregnant'] })];
const base = { date: '2026-12-13', teen: false, seen: [] as string[], pool: POOL };

describe('pickTidbit', () => {
  it('is deterministic: the same inputs give the same tidbit, any number of times', () => {
    const first = pickTidbit(base);
    for (let i = 0; i < 20; i++) expect(pickTidbit({ ...base })).toBe(first);
  });
  it('hashes the date, so another date can give another tidbit and a hash is stable', () => {
    expect(hashString('2026-12-13|')).toBe(hashString('2026-12-13|'));
    const picks = new Set(Array.from({ length: 30 }, (_, i) => pickTidbit({ ...base, date: `2026-12-${String(i + 1).padStart(2, '0')}` })?.id));
    expect(picks.size).toBeGreaterThan(2);
  });
  it('a salt gives a wait screen its own pick for the same day', () => {
    const picks = new Set(['import', 'backup', 'health', 'report', 'privacy', 'insights'].map((salt) => pickTidbit({ ...base, salt })?.id));
    expect(picks.size).toBeGreaterThan(1);
  });
  it('prefers tidbits that fit the phase, whatever the date', () => {
    for (let i = 1; i <= 28; i++) expect(['d', 'e']).toContain(pickTidbit({ ...base, date: `2026-12-${String(i).padStart(2, '0')}`, phase: 'luteal' })?.id);
  });
  it('falls back to the others when none fits the phase', () => {
    expect(pickTidbit({ ...base, phase: 'ovulatory' })).toBeDefined();
  });
  it('teen mode keeps only teen-safe tidbits', () => {
    expect(eligibleTidbits({ ...base, teen: true }).map((t) => t.id)).toEqual(['a', 'b', 'd', 'e', 'f']);
    for (let i = 1; i <= 28; i++) expect(pickTidbit({ ...base, teen: true, date: `2026-12-${String(i).padStart(2, '0')}` })?.teenSafe).toBe(true);
  });
  it('a life state in hideIn drops the tidbit, as a single kind or a list', () => {
    expect(eligibleTidbits({ ...base, lifeState: 'pregnant' }).map((t) => t.id)).not.toContain('f');
    expect(eligibleTidbits({ ...base, lifeState: ['postpartum', 'pregnant'] }).map((t) => t.id)).not.toContain('f');
    expect(eligibleTidbits({ ...base, lifeState: 'perimenopause' }).map((t) => t.id)).toContain('f');
  });
  it('does not repeat until every eligible tidbit has been seen, then starts a new round', () => {
    const seen: string[] = [];
    const ids = Array.from({ length: 6 }, (_, i) => {
      const t = pickTidbit({ ...base, date: `2026-12-${String(i + 1).padStart(2, '0')}`, seen });
      if (t) seen.push(t.id);
      return t?.id;
    });
    expect(new Set(ids).size).toBe(6); // six eligible, six days, six different ones
    expect(pickTidbit({ ...base, seen })).toBeDefined(); // all seen: a new round
  });
  it('gives nothing when nothing is eligible', () => {
    expect(pickTidbit({ ...base, pool: [] })).toBeUndefined();
    expect(pickTidbit({ ...base, teen: true, pool: [mk('x', { teenSafe: false })] })).toBeUndefined();
  });
  it('the real content gives a tidbit to a teen, and none of them is for adults only', () => {
    const t = pickTidbit({ date: '2026-12-13', teen: true, phase: 'luteal', seen: [] });
    expect(t?.teenSafe).toBe(true);
  });
});
