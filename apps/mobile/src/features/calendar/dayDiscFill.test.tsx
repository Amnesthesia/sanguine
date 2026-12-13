// A half-filled day that she logs grows to the solid disc (P8-46 leftover, D-174, D-166); Reduce Motion cross-fades.
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { motionTest } from '@/test/reanimated';
import type { DayCell } from './calendarModel';
import { DayDisc } from './DayCellView';

vi.mock('react-native-svg', () => { const none = () => null; return { default: none, Rect: none, Path: none, Line: none, Circle: none, G: none, Text: none }; });
const cell = (o: Partial<DayCell>): DayCell => ({ date: '2026-11-17', day: 17, inMonth: true, isToday: false, cycleDay: undefined, cycleDayPast: true, period: false, periodEstimate: undefined, periodRest: undefined, fertile: undefined, ovulation: undefined, logged: false, symptoms: false, label: '', ...o }) as DayCell;
beforeEach(() => { vi.useFakeTimers(); motionTest.reduce = false; });
afterEach(() => { cleanup(); vi.useRealTimers(); motionTest.reduce = false; });

describe('the half-filled day fills in', () => {
  it('grows over the solid disc when the day is logged, then settles', () => {
    const { rerender } = render(<DayDisc cell={cell({ periodRest: 'half' })} selected={false} testID="d" />);
    expect(screen.queryByTestId('disc-fill-cover')).toBeNull();
    expect(screen.getByTestId('d-rest')).toBeTruthy();
    rerender(<DayDisc cell={cell({ period: true })} selected={false} testID="d" />);
    expect(screen.getByTestId('disc-fill-cover')).toBeTruthy();
    expect(screen.queryByTestId('d-rest')).toBeNull();
    act(() => { vi.advanceTimersByTime(400); });
    expect(screen.queryByTestId('disc-fill-cover')).toBeNull();
  });
  it('under Reduce Motion the cover only fades (no height change), and ends sooner', () => {
    motionTest.reduce = true;
    const { rerender } = render(<DayDisc cell={cell({ periodRest: 'half' })} selected={false} testID="d" />);
    rerender(<DayDisc cell={cell({ period: true })} selected={false} testID="d" />);
    const cover = screen.getByTestId('disc-fill-cover');
    expect(cover.style.height).toBe('18px');
    act(() => { vi.advanceTimersByTime(150); });
    expect(screen.queryByTestId('disc-fill-cover')).toBeNull();
  });
  it('a day that was never half-filled does not animate, and a ring day does not either', () => {
    const { rerender } = render(<DayDisc cell={cell({})} selected={false} testID="d" />);
    rerender(<DayDisc cell={cell({ period: true })} selected={false} testID="d" />);
    expect(screen.queryByTestId('disc-fill-cover')).toBeNull();
    cleanup();
    const r = render(<DayDisc cell={cell({ periodRest: 'ring' })} selected={false} testID="d" />);
    r.rerender(<DayDisc cell={cell({ period: true })} selected={false} testID="d" />);
    expect(screen.queryByTestId('disc-fill-cover')).toBeNull();
  });
});
