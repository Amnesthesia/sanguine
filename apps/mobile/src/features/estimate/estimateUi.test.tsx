import type { ReactNode } from 'react';
import { type EngineSettings, type History, predict } from '@sanguine/engine';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import en from '../../../../../copy/en-AU.json';
import { ChangedLine, visibleChange } from './ChangedLine';
import { LearningStage } from './LearningStage';
import type { StoredChange } from './changeNote';

const app = vi.hoisted(() => ({ state: {} as Record<string, unknown> }));
const stored = vi.hoisted(() => ({ value: null as unknown }));
vi.mock('@/state/app', () => ({ useApp: (sel?: (s: unknown) => unknown) => (sel ? sel(app.state) : app.state) }));
vi.mock('@/data/settings', () => ({ getSetting: async () => stored.value, setSetting: vi.fn() }));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }), SafeAreaView: ({ children }: { children: ReactNode }) => children }));
afterEach(cleanup);

const S: EngineSettings = { lifeStates: [], recencyLambda: 1, window: 12 };
const hist = (n: number): History => ({
  cycles: Array.from({ length: n + 1 }, (_, i) => ({ id: `c${i}`, start: new Date(Date.UTC(2026, 0, 1 + 28 * i)).toISOString().slice(0, 10), quality: 'valid' as const })),
  temperatures: [], lh: [], mucus: [], cervix: [], logs: [],
});
const TODAY = '2026-12-13';
const stage = (n: number, hasCycles = true) => render(<LearningStage hasCycles={hasCycles} prediction={hasCycles ? predict(hist(n), S, TODAY) : undefined} />);

describe('LearningStage', () => {
  it('shows the count, the bar and the hint under two cycles', () => {
    stage(1);
    expect(screen.getByTestId('learning-stage').textContent).toContain('Learning your cycle · 1 of 2 cycles');
    expect(screen.getByTestId('learning-hint').textContent).toBe('Estimates get sharper as you log.');
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('50');
  });
  it('then reads getting sharper, without the hint, up to six', () => {
    stage(3);
    expect(screen.getByTestId('learning-stage').textContent).toContain('Getting sharper · 3 of 6 cycles');
    expect(screen.queryByTestId('learning-hint')).toBeNull();
  });
  it('is gone at six cycles (an import of six or more skips it) and with nothing logged', () => {
    stage(6);
    expect(screen.queryByTestId('learning-stage')).toBeNull();
    cleanup();
    stage(0, false);
    expect(screen.queryByTestId('learning-stage')).toBeNull();
  });
  it('is gone while estimates are paused', () => {
    render(<LearningStage hasCycles prediction={predict(hist(1), { ...S, lifeStates: [{ kind: 'pregnant', since: '2026-11-01' }] }, TODAY)} />);
    expect(screen.queryByTestId('learning-stage')).toBeNull();
  });
});

const change = (o: Partial<StoredChange> = {}): StoredChange => ({ what: 'next', at: '2026-12-10', before: { point: '2026-10-29', lo: '2026-10-27', hi: '2026-10-31' }, after: { point: '2026-11-02', lo: '2026-10-31', hi: '2026-11-04' }, reason: { code: 'imported', count: 8 }, ...o });

describe('ChangedLine', () => {
  it('shows for 7 days from the day of the change, then not', () => {
    expect(visibleChange(change(), '2026-12-10', true)).toBeDefined();
    expect(visibleChange(change(), '2026-12-16', true)).toBeDefined();
    expect(visibleChange(change(), '2026-12-17', true)).toBeUndefined();
    expect(visibleChange(null, '2026-12-10', true)).toBeUndefined();
  });
  it('never mentions ovulation where it is not shown', () => {
    expect(visibleChange(change({ what: 'ovulation' }), '2026-12-10', false)).toBeUndefined();
    expect(visibleChange(change({ reason: { code: 'ovulation', signal: 'lh' } }), '2026-12-10', false)).toBeUndefined();
    expect(visibleChange(change({ what: 'ovulation' }), '2026-12-10', true)).toBeDefined();
  });
  it('reads "Changed {date}: {reason}." on Today', async () => {
    app.state = { db: {}, today: '2026-12-12', version: 0 };
    stored.value = change();
    render(<ChangedLine showOvulation={false} />);
    expect((await screen.findByTestId('estimate-changed')).textContent).toMatch(/^Changed .*: 8 cycles were imported\.$/);
  });
});

describe('copy', () => {
  const FERTILITY = /fertil|ovulat|conce|pregnan|chance/i;
  it('the learning stage and the next-period change lines name no fertility (teen mode shows them)', () => {
    const strings = (o: unknown): string[] => (typeof o === 'string' ? [o] : o && typeof o === 'object' ? Object.values(o).flatMap(strings) : []);
    expect(strings(en.learning).filter((s) => FERTILITY.test(s))).toEqual([]);
    const e = en.estimateChange;
    expect(strings([e.what.next, e.what.end, e.reason.cycleClosed, e.reason.narrowed, e.reason.setAside, e.reason.lifeState, e.reason.imported_one, e.reason.imported_other, e.reason.fallback, e.line]).filter((s) => FERTILITY.test(s))).toEqual([]);
  });
});
