import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFS, DEFAULT_SYMPTOMS, effectivePrefs, isTeen, loadPrefs, savePrefs, withAddedRules } from './prefs';
import { MAX_RULES, type ReminderRule } from '@/features/notifications/plan';
import { migrate } from './migrate';
import { getSetting, setSetting } from './settings';
import { openTestDb } from './testDb';

describe('settings', () => {
  it('round-trips JSON values with a fallback', async () => {
    const db = openTestDb();
    await migrate(db);
    expect(await getSetting(db, 'x', { a: 1 })).toEqual({ a: 1 });
    await setSetting(db, 'x', { a: 2 });
    await setSetting(db, 'x', { a: 3 });
    expect(await getSetting(db, 'x', { a: 1 })).toEqual({ a: 3 });
  });
});

describe('prefs', () => {
  it('orders symptoms by use unless she chooses fixed (P8-57), and an older save gets the default', async () => {
    const db = openTestDb();
    await migrate(db);
    expect(DEFAULT_PREFS.symptomOrder).toBe('used');
    await setSetting(db, 'prefs', { theme: 'dark' });
    expect((await loadPrefs(db)).symptomOrder).toBe('used');
    await savePrefs(db, { ...DEFAULT_PREFS, symptomOrder: 'fixed' });
    expect((await loadPrefs(db)).symptomOrder).toBe('fixed');
  });
  it('turns "Did you know?" on by default, and an older save gets it on (P8-55)', async () => {
    const db = openTestDb();
    await migrate(db);
    expect(DEFAULT_PREFS.didYouKnow).toBe(true);
    await setSetting(db, 'prefs', { theme: 'dark' });
    expect((await loadPrefs(db)).didYouKnow).toBe(true);
    await savePrefs(db, { ...DEFAULT_PREFS, didYouKnow: false });
    expect((await loadPrefs(db)).didYouKnow).toBe(false);
  });
  it('defaults to cycle-day numbers on and uncertain estimates off', () => {
    expect(DEFAULT_PREFS.calendarCycleDay).toBe(true);
    expect(DEFAULT_PREFS.showUncertainEstimates).toBe(false);
  });
  it('haptics are on by default, an old save gains the default and an explicit off is kept', async () => {
    expect(DEFAULT_PREFS.haptics).toBe(true);
    const db = openTestDb();
    await migrate(db);
    await setSetting(db, 'prefs', { theme: 'dark' });
    expect((await loadPrefs(db)).haptics).toBe(true);
    await savePrefs(db, { ...DEFAULT_PREFS, haptics: false });
    expect((await loadPrefs(db)).haptics).toBe(false);
  });
  it('adds new defaults to old saved prefs and preserves explicit choices', async () => {
    const db = openTestDb();
    await migrate(db);
    await setSetting(db, 'prefs', { theme: 'dark' });
    expect(await loadPrefs(db)).toMatchObject({ calendarCycleDay: true, showUncertainEstimates: false });
    await savePrefs(db, { ...DEFAULT_PREFS, calendarCycleDay: false, showUncertainEstimates: true });
    expect(await loadPrefs(db)).toMatchObject({ calendarCycleDay: false, showUncertainEstimates: true });
    expect(effectivePrefs(await loadPrefs(db), { birthYear: 2012 }, '2026-11-03').showOvulationEstimate).toBe(false);
  });
  it('defaults are the most private option and the 8 default symptoms', () => {
    expect(DEFAULT_SYMPTOMS).toEqual(['cramps', 'headache', 'bloating', 'breast_tenderness', 'mood_low', 'acne', 'fatigue', 'midcycle_spotting']);
    expect(DEFAULT_PREFS.sexLogging).toBe(false);
    expect(DEFAULT_PREFS.notifications).toMatchObject({ enabled: true, late: true, descriptive: false }); // owner, D-090; text stays discreet
    expect(DEFAULT_PREFS.notifications.rules.map((x) => [x.days, x.event])).toEqual([[0, 'follicularEarly'], [3, 'ovulation'], [0, 'lutealEarly'], [3, 'period'], [1, 'period'], [0, 'period'], [1, 'symptoms']]);
    expect(DEFAULT_PREFS.appLock).toBe(false); // D-073: the owner chose no Face ID at launch unless asked for
  });
  it('load merges saved values over defaults', async () => {
    const db = openTestDb();
    await migrate(db);
    expect(await loadPrefs(db)).toEqual(DEFAULT_PREFS);
    await savePrefs(db, { ...DEFAULT_PREFS, theme: 'dark', notifications: { ...DEFAULT_PREFS.notifications, enabled: false, descriptive: true } });
    expect(await loadPrefs(db)).toMatchObject({ theme: 'dark', notifications: { enabled: false, descriptive: true, late: true }, tempUnit: 'C' });
  });
  it('a phone that saved the one reminder switch before D-090 keeps its choice and gets the default rules', async () => {
    const db = openTestDb();
    await migrate(db);
    await setSetting(db, 'prefs', { notifications: { period: false, descriptive: true } });
    const n = (await loadPrefs(db)).notifications;
    expect(n).toMatchObject({ enabled: false, descriptive: true, late: true });
    expect(n.rules).toHaveLength(7);
    expect('period' in n).toBe(false);
  });
  it('saved rules load unchanged: one without text stays without, one with text keeps it', async () => {
    const db = openTestDb();
    await migrate(db);
    const rules = [{ id: 'a', days: 3, event: 'period' }, { id: 'b', days: 0, event: 'lutealLate', text: 'Be kind to yourself' }];
    await setSetting(db, 'prefs', { notifications: { rules, rulesVersion: 2 } });
    expect((await loadPrefs(db)).notifications.rules).toEqual(rules);
  });
  it('a list saved before D-164 gets the period-day and usual-symptoms rules once; one she has is not doubled; a removed one stays removed', async () => {
    const db = openTestDb();
    await migrate(db);
    const rules: ReminderRule[] = [{ id: 'a', days: 3, event: 'period' }, { id: 'mine', days: 0, event: 'period' }];
    await setSetting(db, 'prefs', { notifications: { rules } });
    const loaded = await loadPrefs(db);
    expect(loaded.notifications.rules.map((r) => r.id)).toEqual(['a', 'mine', 'default-symptoms-1']);
    expect(loaded.notifications.rulesVersion).toBe(2);
    await savePrefs(db, { ...loaded, notifications: { ...loaded.notifications, rules: rules } });
    expect((await loadPrefs(db)).notifications.rules.map((r) => r.id)).toEqual(['a', 'mine']);
  });
  it('the added rules never take a list past MAX_RULES', () => {
    const full = Array.from({ length: MAX_RULES }, (_, i) => ({ id: `r${i}`, days: 7, event: 'ovulation' as const }));
    expect(withAddedRules({ ...DEFAULT_PREFS.notifications, rules: full, rulesVersion: undefined }).rules).toHaveLength(MAX_RULES);
  });
  it('teen mode (13-17) hides the ovulation estimate until unlocked; adults follow the preference', () => {
    const today = '2026-10-09';
    expect(isTeen({ birthYear: 2012 }, today)).toBe(true);
    expect(isTeen({ birthYear: 2008 }, today)).toBe(false);
    expect(isTeen({}, today)).toBe(false);
    expect(isTeen({ birthDate: '2008-10-10', birthYear: 2008 }, today)).toBe(true); // 17 until tomorrow
    expect(effectivePrefs(DEFAULT_PREFS, { birthYear: 2012 }, today).showOvulationEstimate).toBe(false);
    expect(effectivePrefs({ ...DEFAULT_PREFS, teenUnlockEstimate: true }, { birthYear: 2012 }, today).showOvulationEstimate).toBe(true);
    expect(effectivePrefs(DEFAULT_PREFS, { birthYear: 1990 }, today).showOvulationEstimate).toBe(true);
    expect(effectivePrefs({ ...DEFAULT_PREFS, showOvulationEstimate: false }, { birthYear: 1990 }, today).showOvulationEstimate).toBe(false);
  });
  it('uncertain estimates need the ovulation estimate to be showable', () => {
    const on = { ...DEFAULT_PREFS, showUncertainEstimates: true };
    expect(effectivePrefs(on, { birthYear: 2012 }, '2026-10-09').showUncertainEstimates).toBe(false); // teen, stored true
    expect(effectivePrefs({ ...on, teenUnlockEstimate: true }, { birthYear: 2012 }, '2026-10-09').showUncertainEstimates).toBe(false); // unlocked teen: never in teen mode (ER-58, D-124)
    expect(effectivePrefs({ ...on, showOvulationEstimate: false }, { birthYear: 1990 }, '2026-10-09').showUncertainEstimates).toBe(false);
    expect(effectivePrefs(on, { birthYear: 1990 }, '2026-10-09').showUncertainEstimates).toBe(true);
  });
});
