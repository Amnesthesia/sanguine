// Edit period on the calendar screen (P8-52): the mode, taps and drags, Done with one Undo, Cancel, the swipe turned off, the "same period?" question.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ISODate } from '@sanguine/engine';
import type { ReactNode } from 'react';
import { Alert } from 'react-native';
import { AccessibilityInfo } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { DEFAULT_PREFS } from '@/data/prefs';
import { migrate } from '@/data/migrate';
import { EventStore } from '@/data/store';
import { openTestDb } from '@/data/testDb';
import { setFlow } from '@/features/logging/actions';

const app = vi.hoisted(() => ({ state: {} as Record<string, unknown> }));
const hap = vi.hoisted(() => vi.fn());
const swipe = vi.hoisted(() => ({ disabled: undefined as boolean | undefined }));
const paint = vi.hoisted(() => ({ props: undefined as undefined | { enabled: boolean; onStart: (i: number) => void; onMove: (i: number) => void; onEnd: () => void } }));
vi.mock('react-native-svg', () => { const none = () => null; return { default: none, Rect: none, Path: none, Line: none, Circle: none, G: none, Text: none }; });
vi.mock('@/state/app', () => ({ useApp: (sel?: (s: unknown) => unknown) => (sel ? sel(app.state) : app.state) }));
vi.mock('@/ui/haptics', () => ({ haptic: hap }));
vi.mock('expo-router', () => ({ useRouter: () => ({ push: vi.fn(), back: vi.fn() }), useLocalSearchParams: () => ({}) }));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }), SafeAreaView: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock('./SwipeMonth', () => ({ SwipeMonth: ({ disabled, children }: { disabled?: boolean; children: ReactNode }) => { swipe.disabled = disabled; return <div>{children}</div>; } }));
// the gesture runs on the native side; the test drives the callbacks it would call
vi.mock('./PaintGrid', () => ({ PaintGrid: (p: NonNullable<typeof paint.props> & { children: ReactNode }) => { paint.props = p; return <div>{p.children}</div>; } }));
vi.mock('./SheetMotion', () => ({ SheetMotion: ({ detent, children }: { detent: string; children: (d: string, h: number) => { grip: ReactNode; body?: ReactNode } }) => { const c = children(detent, 700); return <>{c.grip}{c.body}</>; } }));
vi.mock('@/services/locale', () => ({ deviceWeekStart: () => 'mon', deviceRegion: () => 'AU' }));
import CalendarScreen from '@/app/(tabs)/calendar';
import { ToastHost } from '@/ui/Toast';

const TODAY = '2026-11-18';
async function setup(days: Array<[string, 'light' | 'medium' | 'heavy']> = []) {
  const db = openTestDb();
  await migrate(db);
  let n = 0;
  const store = new EventStore(db, { nowMs: () => 1_700_000_000_000 + n++, iso: () => `${TODAY}T08:00:00+10:00`, tz: () => 'Australia/Brisbane', randomBytes: (k) => Uint8Array.from({ length: k }, (_, i) => (n + i) % 256) });
  for (const [d, l] of days) await setFlow(store, d as ISODate, l);
  const refresh = vi.fn(async () => { app.state = { ...app.state, version: (app.state.version as number) + 1 }; });
  app.state = { db, store, today: TODAY, prefs: { ...DEFAULT_PREFS }, profile: {}, version: 0, refresh, muteFlag: vi.fn(), history: { cycles: [], logs: [] }, settings: undefined, prediction: undefined };
  return { db, store, refresh };
}
beforeEach(() => {
  Object.assign(AccessibilityInfo, { isReduceTransparencyEnabled: vi.fn().mockResolvedValue(true), addEventListener: vi.fn(() => ({ remove: vi.fn() })), announceForAccessibility: vi.fn() });
  hap.mockClear(); swipe.disabled = undefined; paint.props = undefined;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const view = () => render(<><CalendarScreen /><ToastHost /></>);
const checked = (d: string) => screen.getByTestId(`day-${d}`).getAttribute('aria-checked');
// the period days load after the first paint: wait for the first one to be drawn before entering, as she would see it
const enter = async (first?: string) => {
  await waitFor(() => expect(screen.getByTestId('cal-edit-period')).toBeTruthy());
  if (first) await waitFor(() => expect(screen.getByTestId(`disc-${first}`).style.backgroundColor).toBe('rgb(184, 50, 74)'));
  fireEvent.click(screen.getByTestId('cal-edit-period'));
};
const flows = async (db: ReturnType<typeof openTestDb>) => (await db.all<{ day: string; flow: string }>("SELECT day, flow FROM daily_log WHERE flow IS NOT NULL AND flow != 'none' ORDER BY day")).map((r) => `${r.day}:${r.flow}`);

describe('Edit period on the calendar', () => {
  it('enters the mode: the swipe is off, the day sheet gives way, a future day cannot be edited', async () => {
    await setup([['2026-11-10', 'medium']]);
    view();
    expect(screen.getByTestId('day-card')).toBeTruthy();
    expect(swipe.disabled).toBe(false);
    await enter('2026-11-10');
    expect(screen.getByTestId('cal-edit-bar')).toBeTruthy();
    expect(screen.queryByTestId('day-card')).toBeNull();
    expect(swipe.disabled).toBe(true);
    expect(paint.props?.enabled).toBe(true);
    expect(screen.getByTestId('day-2026-11-20').getAttribute('aria-disabled')).toBe('true');
    expect(checked('2026-11-10')).toBe('true');
    expect(checked('2026-11-11')).toBe('false');
    expect(screen.getByTestId('day-2026-11-11').getAttribute('aria-label')).toMatch(/11 November, not a period day$/);
    expect(screen.getByTestId('day-2026-11-10').getAttribute('aria-label')).toMatch(/10 November, period day$/);
    expect(screen.getByTestId('day-2026-11-20').getAttribute('aria-label')).toMatch(/future day, cannot be edited$/);
  });

  it('tapping toggles a day with a tick; Done writes it in one batch with her usual flow, a success tick and one Undo', async () => {
    const { db } = await setup([['2026-11-10', 'heavy']]);
    view();
    await enter('2026-11-10');
    hap.mockClear();
    fireEvent.click(screen.getByTestId('day-2026-11-11'));
    fireEvent.click(screen.getByTestId('day-2026-11-12'));
    expect(checked('2026-11-11')).toBe('true');
    expect(hap.mock.calls.filter((c) => c[0] === 'select')).toHaveLength(2);
    // nothing is written before Done
    expect(await flows(db)).toEqual(['2026-11-10:heavy']);
    fireEvent.click(screen.getByTestId('cal-edit-done'));
    await waitFor(() => expect(screen.queryByTestId('cal-edit-bar')).toBeNull());
    expect(await flows(db)).toEqual(['2026-11-10:heavy', '2026-11-11:medium', '2026-11-12:medium']);
    expect(hap.mock.calls.some((c) => c[0] === 'success')).toBe(true);
    expect(screen.getByText('Period updated')).toBeTruthy();
    fireEvent.click(screen.getByText('Undo'));
    await waitFor(async () => expect(await flows(db)).toEqual(['2026-11-10:heavy']));
  });

  it('a drag paints every day it crosses, one tick per new day, and a drag from a painted day unpaints', async () => {
    const { db } = await setup();
    view();
    await enter();
    const cells = [...document.querySelectorAll<HTMLElement>('[data-testid^="day-2026-"]')].map((e) => e.getAttribute('data-testid') as string);
    const at = (d: string) => cells.indexOf(`day-${d}`);
    hap.mockClear();
    act(() => paint.props?.onStart(at('2026-11-03')));
    act(() => paint.props?.onMove(at('2026-11-07'))); // a quick drag skips cells: the days between are painted too
    act(() => paint.props?.onMove(at('2026-11-07'))); // staying on a day paints nothing new
    act(() => paint.props?.onEnd());
    for (const d of ['03', '04', '05', '06', '07']) expect(checked(`2026-11-${d}`)).toBe('true');
    expect(checked('2026-11-08')).toBe('false');
    expect(hap.mock.calls.filter((c) => c[0] === 'select')).toHaveLength(5);
    act(() => paint.props?.onStart(at('2026-11-07'))); // begins on a painted day: erases
    act(() => paint.props?.onMove(at('2026-11-06')));
    act(() => paint.props?.onEnd());
    expect(checked('2026-11-06')).toBe('false');
    expect(checked('2026-11-05')).toBe('true');
    fireEvent.click(screen.getByTestId('cal-edit-done'));
    await waitFor(async () => expect(await flows(db)).toEqual(['2026-11-03:medium', '2026-11-04:medium', '2026-11-05:medium']));
  });

  it('a drag never paints a future day', async () => {
    await setup();
    view();
    await enter();
    const cells = [...document.querySelectorAll<HTMLElement>('[data-testid^="day-2026-"]')].map((e) => e.getAttribute('data-testid') as string);
    act(() => paint.props?.onStart(cells.indexOf('day-2026-11-17')));
    act(() => paint.props?.onMove(cells.indexOf('day-2026-11-21')));
    act(() => paint.props?.onEnd());
    expect(checked('2026-11-18')).toBe('true');
    expect(checked('2026-11-19')).toBe('false');
    expect(checked('2026-11-21')).toBe('false');
  });

  it('unpainting a logged day writes no flow for it; Cancel discards every change', async () => {
    const { db, refresh } = await setup([['2026-11-10', 'medium'], ['2026-11-11', 'medium']]);
    view();
    await enter('2026-11-10');
    fireEvent.click(screen.getByTestId('day-2026-11-11'));
    fireEvent.click(screen.getByTestId('day-2026-11-14'));
    expect(checked('2026-11-11')).toBe('false');
    fireEvent.click(screen.getByTestId('cal-edit-cancel'));
    await waitFor(() => expect(screen.queryByTestId('cal-edit-bar')).toBeNull());
    expect(await flows(db)).toEqual(['2026-11-10:medium', '2026-11-11:medium']);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('Done with nothing changed writes nothing and just leaves the mode', async () => {
    const { db, refresh } = await setup([['2026-11-10', 'medium']]);
    view();
    await enter('2026-11-10');
    fireEvent.click(screen.getByTestId('cal-edit-done'));
    await waitFor(() => expect(screen.queryByTestId('cal-edit-bar')).toBeNull());
    expect(await flows(db)).toEqual(['2026-11-10:medium']);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('a run 3 to 7 days from another asks "same period?" once at Done, and her answer is written', async () => {
    const { db } = await setup([['2026-11-01', 'medium']]);
    const alert = vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    view();
    await enter('2026-11-01');
    fireEvent.click(screen.getByTestId('day-2026-11-06'));
    fireEvent.click(screen.getByTestId('day-2026-11-07'));
    expect(alert).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('cal-edit-done'));
    await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
    expect(await flows(db)).toEqual(['2026-11-01:medium']); // nothing written until she answers
    const buttons = alert.mock.calls[0]?.[2] ?? [];
    expect(buttons.map((b) => b.text)).toEqual(['Same period', 'A new period', 'Cancel']);
    buttons[1]?.onPress?.();
    await waitFor(async () => expect(await flows(db)).toEqual(['2026-11-01:medium', '2026-11-06:medium', '2026-11-07:medium']));
    expect((await db.all('SELECT start_day FROM cycle ORDER BY start_day')).map((c) => (c as { start_day: string }).start_day)).toEqual(['2026-11-01', '2026-11-06']);
  });
});
