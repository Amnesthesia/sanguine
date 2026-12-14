import type { ReactNode } from 'react';
import { addDays, type EngineSettings, type History, type ISODate, predict } from '@sanguine/engine';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { DEFAULT_PREFS } from '@/data/prefs';
import { migrate } from '@/data/migrate';
import { getSetting } from '@/data/settings';
import { EventStore } from '@/data/store';
import { openTestDb } from '@/data/testDb';
import { dayState, setFlow } from '@/features/logging/actions';

const app = vi.hoisted(() => ({ state: {} as Record<string, unknown> }));
const nav = vi.hoisted(() => ({ back: vi.fn(), params: {} as Record<string, string> }));
vi.mock('@/state/app', () => ({ useApp: (sel?: (s: unknown) => unknown) => (sel ? sel(app.state) : app.state) }));
vi.mock('expo-router', () => ({ useRouter: () => ({ push: vi.fn(), back: nav.back }), useLocalSearchParams: () => nav.params }));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }), SafeAreaView: ({ children }: { children: ReactNode }) => children }));
vi.mock('expo-glass-effect', () => ({ GlassView: ({ children }: { children: ReactNode }) => <div>{children}</div>, isLiquidGlassAvailable: () => false, isGlassEffectAPIAvailable: () => false }));
const hap = vi.hoisted(() => vi.fn());
vi.mock('@/ui/haptics', () => ({ haptic: hap }));
vi.mock('expo-blur', () => ({ BlurView: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
import { CatchUpSheet } from './CatchUpSheet';
import { ToastHost } from '@/ui/Toast';

const S: EngineSettings = { lifeStates: [], recencyLambda: 1, window: 12 };
const START = '2026-10-01' as ISODate;
const TODAY = addDays(START, 4);

/** Three 5-day periods (heavy on day 3), then 1 Oct logged only. */
async function setup() {
  const db = openTestDb();
  await migrate(db);
  let n = 0;
  const store = new EventStore(db, { nowMs: () => 1_700_000_000_000 + n++, iso: () => `${TODAY}T08:00:00+10:00`, tz: () => 'Australia/Brisbane', randomBytes: (k) => Uint8Array.from({ length: k }, (_, i) => (n + i) % 256) });
  for (const off of [-84, -56, -28]) for (let k = 0; k < 5; k++) await setFlow(store, addDays(START, off + k), k === 2 ? 'heavy' : 'medium');
  await setFlow(store, START, 'medium');
  const { history, settings } = await store.engineInputs();
  app.state = { db, store, today: TODAY, history, settings: { ...S, ...settings }, prediction: predict(history as History, S, TODAY), prefs: DEFAULT_PREFS, profile: {}, version: 0, refresh: vi.fn().mockResolvedValue(undefined) };
  return { db, store };
}
beforeEach(() => { Object.assign(AccessibilityInfo, { isReduceTransparencyEnabled: vi.fn().mockResolvedValue(false), addEventListener: vi.fn(() => ({ remove: vi.fn() })), announceForAccessibility: vi.fn() }); });
afterEach(() => { cleanup(); nav.back.mockClear(); nav.params = {}; });

describe('catch-up sheet (P8-46 c)', () => {
  it('lists the unlogged days with her usual flow as the suggestion; nothing is written until Save, which is one batch with one Undo', async () => {
    const { db } = await setup();
    render(<><ToastHost /><CatchUpSheet /></>);
    const day3 = addDays(START, 2);
    expect(screen.getByTestId(`catch-up-row-${addDays(START, 1)}`)).toBeTruthy();
    expect(screen.getByTestId(`catch-up-flow-${day3}-heavy`).getAttribute('aria-checked')).toBe('true'); // day 3 is usually heavy
    expect(screen.getByTestId(`catch-up-flow-${addDays(START, 1)}-medium`).getAttribute('aria-checked')).toBe('true');
    expect((await dayState(db, addDays(START, 1))).flow).toBeNull();
    fireEvent.click(screen.getByTestId(`catch-up-flow-${day3}-light`)); // her own choice replaces the suggestion
    fireEvent.click(screen.getByTestId('catch-up-save'));
    await waitFor(async () => expect((await dayState(db, day3)).flow).toBe('light'));
    expect((await dayState(db, addDays(START, 1))).flow).toBe('medium');
    expect((await dayState(db, TODAY)).flow).toBe('medium'); // days 2 to 4 and today: the sheet reaches up to today
    expect(nav.back).toHaveBeenCalled();
    expect(await getSetting<string[]>(db, 'catchUpAnswered', [])).toEqual([`cyc-${START}`]);
    await waitFor(() => expect(screen.getByTestId('toast').textContent).toContain('Filled in'));
    fireEvent.click(screen.getByLabelText('Undo'));
    await waitFor(async () => expect((await dayState(db, day3)).flow).toBeNull());
    expect((await dayState(db, addDays(START, 1))).flow).toBeNull();
    expect(await getSetting<string[]>(db, 'catchUpAnswered', [])).toEqual([]);
  });
  it('ticks on a flow tap and gives the success tick only once Save has written the days', async () => {
    const { db } = await setup();
    hap.mockClear();
    render(<><ToastHost /><CatchUpSheet /></>);
    const day3 = addDays(START, 2);
    fireEvent.click(screen.getByTestId(`catch-up-flow-${day3}-light`));
    expect(hap).toHaveBeenLastCalledWith('select');
    expect(hap).not.toHaveBeenCalledWith('success');
    fireEvent.click(screen.getByTestId('catch-up-save'));
    await waitFor(async () => expect((await dayState(db, day3)).flow).toBe('light'));
    expect(hap).toHaveBeenCalledWith('success');
  });
  it('switching a day off drops it and the days after it', async () => {
    const { db } = await setup();
    render(<CatchUpSheet />);
    fireEvent.click(screen.getByTestId(`catch-up-include-${addDays(START, 3)}`));
    expect(screen.queryByTestId(`catch-up-flow-${addDays(START, 3)}-medium`)).toBeNull();
    fireEvent.click(screen.getByTestId('catch-up-save'));
    await waitFor(async () => expect((await dayState(db, addDays(START, 2))).flow).toBe('heavy'));
    expect((await dayState(db, addDays(START, 3))).flow).toBeNull();
  });
  it('"It was just 1 day" writes a period end on the last logged day and nothing else', async () => {
    const { db, store } = await setup();
    render(<CatchUpSheet />);
    fireEvent.click(screen.getByTestId('catch-up-just'));
    await waitFor(async () => expect((await store.events()).some((e) => e.kind === 'period.end' && e.effective_day === START)).toBe(true));
    expect((await dayState(db, addDays(START, 1))).flow).toBeNull();
  });
  it('Not now writes no flow and keeps the answer for this period', async () => {
    const { db } = await setup();
    render(<CatchUpSheet />);
    fireEvent.click(screen.getByTestId('catch-up-not-now'));
    await waitFor(async () => expect(await getSetting<string[]>(db, 'catchUpAnswered', [])).toEqual([`cyc-${START}`]));
    expect((await dayState(db, addDays(START, 1))).flow).toBeNull();
  });
  it('opened up to a day ("Fill in to here") it covers only the days to that day', async () => {
    await setup();
    nav.params = { to: addDays(START, 2) };
    render(<CatchUpSheet />);
    expect(screen.getByTestId(`catch-up-row-${addDays(START, 2)}`)).toBeTruthy();
    expect(screen.queryByTestId(`catch-up-row-${addDays(START, 3)}`)).toBeNull();
  });
});
