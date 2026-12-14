import type { ReactNode } from 'react';
import { addDays, type EngineSettings, type History, type ISODate, predict } from '@sanguine/engine';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { migrate } from '@/data/migrate';
import { getSetting } from '@/data/settings';
import { EventStore } from '@/data/store';
import { openTestDb } from '@/data/testDb';
import { setFlow } from '@/features/logging/actions';

vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }), SafeAreaView: ({ children }: { children: ReactNode }) => children }));
vi.mock('expo-glass-effect', () => ({ GlassView: ({ children }: { children: ReactNode }) => <div>{children}</div>, isLiquidGlassAvailable: () => false, isGlassEffectAPIAvailable: () => false }));
vi.mock('expo-blur', () => ({ BlurView: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
import { showToast, ToastHost } from '@/ui/Toast';
import { ESTIMATE_CHANGE, noteEstimateChange, toastText } from './changeNote';
import { snapshotOf } from './explainChange';

const S: EngineSettings = { lifeStates: [], recencyLambda: 1, window: 12 };
const TODAY = '2026-12-10' as ISODate;

async function setup() {
  const db = openTestDb();
  await migrate(db);
  let n = 0;
  const store = new EventStore(db, { nowMs: () => 1_700_000_000_000 + n++, iso: () => `${TODAY}T08:00:00+10:00`, tz: () => 'Australia/Brisbane', randomBytes: (k) => Uint8Array.from({ length: k }, (_, i) => (n + i) % 256) });
  // 28-day cycles from 13 Sep, the last period 8 Nov
  for (const start of ['2026-09-13', '2026-10-11', '2026-11-08'] as ISODate[]) for (let k = 0; k < 4; k++) await setFlow(store, addDays(start, k), 'medium');
  const snap = async (today: ISODate) => { const { history, settings } = await store.engineInputs(); return snapshotOf(predict(history as History, { ...S, ...settings }, today), history as History, { ...S, ...settings }); };
  const note = async (before: Awaited<ReturnType<typeof snap>>, today: ISODate, showOvulation = true, refresh = vi.fn().mockResolvedValue(undefined)) =>
    noteEstimateChange({ db, store, before, after: await snap(today), today, showOvulation, refresh });
  return { db, store, snap, note };
}

beforeEach(() => { Object.assign(AccessibilityInfo, { isReduceTransparencyEnabled: vi.fn().mockResolvedValue(false), addEventListener: vi.fn(() => ({ remove: vi.fn() })), announceForAccessibility: vi.fn() }); });
afterEach(() => { cleanup(); showToast('', undefined); });

describe('noteEstimateChange', () => {
  it('after her own period start closes a cycle the toast gives the old range, the new range and why, with Undo that retracts what she wrote', async () => {
    const { store, db, snap, note } = await setup();
    await note(await snap(TODAY), TODAY); // first look: only sets the watermark
    const before = await snap(TODAY);
    // the cycle that began 8 Nov closes at 35 days: she logs the next period on 13 Dec
    const written = await setFlow(store, '2026-12-13', 'medium');
    const refresh = vi.fn().mockResolvedValue(undefined);
    render(<ToastHost />);
    await note(before, '2026-12-13', true, refresh);
    const stored = await getSetting<{ reason: { code: string; days: number } } | null>(db, ESTIMATE_CHANGE, null);
    expect(stored?.reason).toEqual({ code: 'cycleClosed', days: 35 });
    await waitFor(() => expect(screen.getByTestId('toast').textContent).toMatch(/^Next period now .* \(was .*\)\. A cycle closed at 35 days\.$/));
    fireEvent.click(screen.getByLabelText('Undo'));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    const events = await store.events();
    expect(events.filter((e) => e.kind === 'retract').length).toBe(written.length);
  });

  it('folds into the toast of the write that follows it, whose Undo it keeps', async () => {
    const { store, snap, note } = await setup();
    await note(await snap(TODAY), TODAY);
    const before = await snap(TODAY);
    await setFlow(store, '2026-12-13', 'medium');
    render(<ToastHost />);
    await note(before, '2026-12-13');
    showToast('Logged Medium', { label: 'Undo', onPress: vi.fn() });
    await waitFor(() => expect(screen.getByTestId('toast').textContent).toMatch(/^Logged Medium Next period now .*A cycle closed at 35 days\.$/));
  });

  it('stores a change that arrived by itself (another source) but shows no toast', async () => {
    const { store, db, snap, note } = await setup();
    await note(await snap(TODAY), TODAY);
    const before = await snap(TODAY);
    await store.append({ kind: 'flow', payload: { day: '2026-12-13', level: 'medium', flow_kind: 'period' }, provenance: 'sensor' });
    render(<ToastHost />);
    await note(before, '2026-12-13');
    expect((await getSetting(db, ESTIMATE_CHANGE, null))).not.toBeNull();
    expect(screen.queryByTestId('toast')).toBeNull();
  });

  it('says nothing when nothing she can see moved, and does not store', async () => {
    const { db, snap, note } = await setup();
    await note(await snap(TODAY), TODAY);
    render(<ToastHost />);
    await note(await snap(TODAY), TODAY);
    expect(await getSetting(db, ESTIMATE_CHANGE, null)).toBeNull();
    expect(screen.queryByTestId('toast')).toBeNull();
  });

  it('toastText words the ovulation estimate only for an ovulation change', async () => {
    const t = toastText({ what: 'next', before: { point: '2026-10-29', lo: '2026-10-27', hi: '2026-10-31' }, after: { point: '2026-11-02', lo: '2026-10-31', hi: '2026-11-04' }, reason: { code: 'narrowed', from: 9, to: 5 } });
    expect(t).toMatch(/Your range narrowed from 9 to 5 days\.$/);
    expect(t).not.toMatch(/ovulation/i);
  });
});
