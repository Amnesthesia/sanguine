import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ os: 'ios' }));
vi.mock('react-native', () => ({ Platform: { get OS() { return h.os; } } }));
vi.mock('expo-haptics', () => ({
  selectionAsync: vi.fn().mockResolvedValue(undefined),
  notificationAsync: vi.fn().mockResolvedValue(undefined),
  impactAsync: vi.fn().mockResolvedValue(undefined),
  performAndroidHapticsAsync: vi.fn().mockResolvedValue(undefined),
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  AndroidHaptics: { Segment_Tick: 'segment-tick', Confirm: 'confirm', Reject: 'reject', Context_Click: 'context-click' },
}));
import * as Haptics from 'expo-haptics';
import { haptic, setHapticsEnabled } from './haptics';

beforeEach(() => { vi.clearAllMocks(); h.os = 'ios'; setHapticsEnabled(true); });

describe('haptic vocabulary (P8-54)', () => {
  it('maps the four events to their iOS calls', () => {
    haptic('select'); expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
    haptic('success'); expect(Haptics.notificationAsync).toHaveBeenLastCalledWith('success');
    haptic('remove'); expect(Haptics.impactAsync).toHaveBeenLastCalledWith('medium');
    haptic('warn'); expect(Haptics.notificationAsync).toHaveBeenLastCalledWith('warning');
  });
  it('uses the closest Android haptic constants, which need no VIBRATE permission', () => {
    h.os = 'android';
    for (const e of ['select', 'success', 'remove', 'warn'] as const) haptic(e);
    expect((Haptics.performAndroidHapticsAsync as ReturnType<typeof vi.fn>).mock.calls.map((c) => c[0])).toEqual(['segment-tick', 'confirm', 'context-click', 'reject']);
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
  });
  it('the Haptics switch turns every event off, and back on', () => {
    setHapticsEnabled(false);
    for (const e of ['select', 'success', 'remove', 'warn'] as const) haptic(e);
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
    setHapticsEnabled(true);
    haptic('select');
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
  });
  it('a failing haptic engine never throws', () => {
    (Haptics.selectionAsync as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('no engine'));
    expect(() => haptic('select')).not.toThrow();
  });
});

describe('haptics are routed through ui/haptics.ts', () => {
  const root = join(__dirname, '..');
  const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(p) ? [p] : []; });
  it('no file outside ui/haptics.ts imports expo-haptics', () => {
    const own = join(__dirname, 'haptics.ts');
    const hits = walk(root).filter((f) => f !== own && !/\.test\.tsx?$/.test(f) && /from 'expo-haptics'|require\('expo-haptics'\)/.test(readFileSync(f, 'utf8')));
    expect(hits).toEqual([]);
  });
});
