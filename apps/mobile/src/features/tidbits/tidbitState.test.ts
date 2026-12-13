import { describe, expect, it } from 'vitest';
import { migrate } from '@/data/migrate';
import { openTestDb } from '@/data/testDb';
import { EMPTY_STATE, loadTidbitState, resolveToday, saveTidbitState } from './tidbitState';

const day = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;
const input = (n: number) => ({ date: day(n), teen: false });

describe('resolveToday', () => {
  it('picks once a day and keeps the pick through the day, even if the phase changes', () => {
    const a = resolveToday(EMPTY_STATE, { ...input(1), phase: 'luteal' });
    expect(a.tidbit).toBeDefined();
    expect(a.state.shown).toBe(a.tidbit?.id);
    expect(a.state.seen).toEqual([a.tidbit?.id]);
    const b = resolveToday(a.state, { ...input(1), phase: 'menstrual' });
    expect(b.tidbit).toBe(a.tidbit);
    expect(b.state).toBe(a.state); // nothing to write
  });
  it('shows a different one on the next day, and none twice in a round', () => {
    let state = EMPTY_STATE;
    const ids: string[] = [];
    for (let n = 1; n <= 28; n++) { const r = resolveToday(state, input(n)); state = r.state; ids.push(r.tidbit?.id as string); }
    expect(new Set(ids).size).toBe(28);
  });
  it('replaces today\'s pick when a life state now hides it', () => {
    const a = resolveToday(EMPTY_STATE, input(1));
    const kept = resolveToday(a.state, { ...input(1), lifeState: 'pregnant' });
    if (a.tidbit?.hideIn?.includes('pregnant')) expect(kept.tidbit?.id).not.toBe(a.tidbit.id);
    else expect(kept.tidbit).toBe(a.tidbit);
  });
  it('keeps her hide for the day when it picks, and drops it the next day', () => {
    const hidden = { ...EMPTY_STATE, hiddenOn: day(1) };
    expect(resolveToday(hidden, input(1)).state.hiddenOn).toBe(day(1));
    expect(resolveToday(hidden, input(2)).state.hiddenOn).toBeUndefined();
  });
});

describe('the stored state', () => {
  it('a store that cannot be read gives the empty state: a tidbit never breaks the screen it sits on', async () => {
    const broken = { get: () => Promise.reject(new Error('locked')) } as never;
    expect(await loadTidbitState(broken)).toEqual(EMPTY_STATE);
  });
  it('round-trips, and an empty store reads as nothing seen', async () => {
    const db = openTestDb();
    await migrate(db);
    expect(await loadTidbitState(db)).toEqual({ seen: [] });
    await saveTidbitState(db, { seen: ['a'], day: day(1), shown: 'a', hiddenOn: day(1) });
    expect(await loadTidbitState(db)).toEqual({ seen: ['a'], day: day(1), shown: 'a', hiddenOn: day(1) });
  });
});
