// The recap card: the sentences, a ledger row that has not landed yet and arrives later, the unconfirmed end, a set-aside cycle, dismissal.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import type { CycleRecord, DailyLog } from '@sanguine/engine';

vi.mock('react-native-svg', () => {
  const el = (tag: string) => ({ children, strokeWidth, ...p }: Record<string, unknown>) => { const Tag = tag as 'g'; return <Tag {...(p as object)}>{children as never}</Tag>; };
  return { default: el('svg'), Circle: el('circle'), Line: el('line'), Polyline: el('polyline') };
});
const app = vi.hoisted(() => ({ state: {} as Record<string, unknown>, rows: [] as Array<Record<string, unknown>>, energy: [] as Array<Record<string, unknown>> }));
vi.mock('@/state/app', () => ({ useApp: () => app.state }));
vi.mock('@/data/ledger', () => ({ ledgerRows: async () => app.rows }));
vi.mock('@/features/logging/actions', () => ({ energyDays: async () => app.energy }));
const hap = vi.hoisted(() => vi.fn());
vi.mock('@/ui/haptics', () => ({ haptic: hap }));
import { formatRange } from '@/ui/format';
import { RecapCard } from './RecapCard';

afterEach(cleanup);
const past = (start: string, len: number, next: string): CycleRecord => ({ id: `p-${start}`, start, nextStart: next, length: len, quality: 'valid' });
const records: CycleRecord[] = [past('2026-04-27', 32, '2026-05-29'), past('2026-05-29', 30, '2026-06-28'), past('2026-06-28', 29, '2026-07-27'), past('2026-07-27', 28, '2026-08-24'),
  { id: 'c1', start: '2026-08-24', end: '2026-08-28', nextStart: '2026-09-24', length: 31, bleedDays: 5, quality: 'valid' }, { id: 'c2', start: '2026-09-24', quality: 'valid' }];
const logs: DailyLog[] = [{ date: '2026-08-25', symptoms: [{ code: 'cramps', intensity: 2 }] }, { date: '2026-08-26', symptoms: [{ code: 'cramps', intensity: 1 }] }];
const row = { cycleId: 'c1', lo80: '2026-09-22', hi80: '2026-09-27', actual: '2026-09-24' };

beforeEach(() => {
  hap.mockClear();
  app.rows = [row];
  app.energy = [];
  app.state = { db: {}, store: { ledgerSettled: async () => {} }, version: 0, history: { logs }, prediction: { nextPeriod: { i80: { lo: '2026-10-22', hi: '2026-10-24' } } } };
});

describe('RecapCard', () => {
  it('says how long, whether the estimate was right, the bleed days, her symptoms and how the next range changed', async () => {
    render(<RecapCard cycle={records[4] as CycleRecord} records={records} />);
    expect(screen.getByTestId('recap-length').textContent).toBe('31 days, within your usual 28–32.');
    await waitFor(() => expect(screen.getByTestId('recap-accuracy').textContent).toBe(`Your period started inside the range Sanguine showed (${formatRange('2026-09-22', '2026-09-27')}).`));
    expect(screen.getByTestId('recap-bleed').textContent).toBe('Period: 5 days');
    expect(screen.getByTestId('recap-symptoms').textContent).toContain('Cramps: logged on 2 days, mostly on days 2 to 3');
    expect(screen.getByTestId('recap-symptoms').textContent).toContain('It does not change any estimate');
    expect(screen.getByTestId('recap-range').textContent).toBe('Your next range is 3 days wide, down from 6.');
  });

  it('shows the card without the accuracy line while the ledger row is missing, and adds it when the row lands', async () => {
    app.rows = [];
    const noop = () => {};
    let release: () => void = noop;
    app.state = { ...app.state, store: { ledgerSettled: () => new Promise<void>((r) => { release = () => { app.rows = [row]; r(); }; }) } };
    render(<RecapCard cycle={records[4] as CycleRecord} records={records} />);
    expect(screen.getByTestId('recap-length')).toBeTruthy();
    expect(screen.queryByTestId('recap-accuracy')).toBeNull();
    expect(screen.queryByTestId('recap-range')).toBeNull();
    await waitFor(() => expect(release).not.toBe(noop));
    release();
    await waitFor(() => expect(screen.getByTestId('recap-accuracy')).toBeTruthy());
    expect(screen.getByTestId('recap-range')).toBeTruthy();
  });

  it('an unconfirmed end reads "End not logged", never "1 day"', () => {
    const c: CycleRecord = { id: 'c1', start: '2026-08-24', end: '2026-08-24', endUnknown: true, nextStart: '2026-09-24', length: 31, quality: 'valid' };
    render(<RecapCard cycle={c} records={records.map((r) => (r.id === 'c1' ? c : r))} />);
    expect(screen.getByTestId('recap-bleed').textContent).toBe('Period: End not logged');
    expect(screen.queryByText(/1 day\b/)).toBeNull();
  });

  it('a cycle set aside says so with the quality word and claims nothing about accuracy', async () => {
    const c: CycleRecord = { ...(records[4] as CycleRecord), length: 52, quality: 'suspect_skip' };
    render(<RecapCard cycle={c} records={records.map((r) => (r.id === 'c1' ? c : r))} />);
    expect(screen.getByTestId('recap-set-aside').textContent).toBe('This cycle is left out of your estimates (unusually long).');
    await Promise.resolve();
    expect(screen.queryByTestId('recap-accuracy')).toBeNull();
    expect(screen.queryByTestId('recap-range')).toBeNull();
  });

  it('draws the energy curve only when energy was logged, and names it for screen readers', async () => {
    const { rerender } = render(<RecapCard cycle={records[4] as CycleRecord} records={records} />);
    expect(screen.queryByTestId('recap-energy')).toBeNull();
    app.energy = [{ day: '2026-08-25', level: 2 }, { day: '2026-08-27', level: 4 }];
    app.state = { ...app.state, version: 1 };
    rerender(<RecapCard cycle={records[4] as CycleRecord} records={records} />);
    await waitFor(() => expect(screen.getByTestId('recap-energy').getAttribute('aria-label') ?? screen.getByTestId('recap-energy').getAttribute('accessibilityLabel')).toContain('2 days, between 2 and 4 out of 5'));
  });

  it('Dismiss and See this cycle show only when given, and Dismiss ticks', () => {
    const dismiss = vi.fn();
    const open = vi.fn();
    const { rerender } = render(<RecapCard cycle={records[4] as CycleRecord} records={records} />);
    expect(screen.queryByTestId('recap-dismiss')).toBeNull();
    rerender(<RecapCard cycle={records[4] as CycleRecord} records={records} onDismiss={dismiss} onOpen={open} />);
    fireEvent.click(screen.getByTestId('recap-dismiss'));
    fireEvent.click(screen.getByTestId('recap-open'));
    expect(dismiss).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledTimes(1);
    expect(hap).toHaveBeenCalledWith('select');
  });
});
