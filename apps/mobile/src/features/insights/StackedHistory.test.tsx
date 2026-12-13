// The stacked history view: one accessible row per cycle with a spoken summary, symptom chips defaulting to the three most logged, both alignments.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import type { CycleRecord, DailyLog } from '@sanguine/engine';

const scale = vi.hoisted(() => ({ value: 1 }));
vi.mock('@/ui/useFontScale', () => ({ useFontScale: () => scale.value, LARGE: 1.3 }));
vi.mock('react-native-svg', () => {
  const el = (tag: string) => ({ children, textAnchor, fontSize, strokeWidth, strokeDasharray, rx, ...p }: Record<string, unknown>) => {
    const Tag = tag as 'g';
    return <Tag {...(p as object)}>{children as never}</Tag>;
  };
  return { default: el('svg'), Circle: el('circle'), Line: el('line'), Polygon: el('polygon'), Polyline: el('polyline'), Rect: el('rect'), Text: el('text') };
});
import { rowSummary, StackedHistory } from './StackedHistory';

afterEach(cleanup);
const cycles: CycleRecord[] = [
  { id: 'a', start: '2026-08-01', end: '2026-08-05', nextStart: '2026-08-30', length: 29, quality: 'valid' },
  { id: 'b', start: '2026-08-30', nextStart: '2026-10-20', length: 51, quality: 'suspect_skip' },
  { id: 'c', start: '2026-10-20', quality: 'valid' },
];
const logs: DailyLog[] = [
  { date: '2026-08-01', flow: 'medium' }, { date: '2026-08-02', flow: 'heavy' },
  { date: '2026-08-26', symptoms: [{ code: 'headache', intensity: 1 }, { code: 'cramps', intensity: 2 }] },
  { date: '2026-08-27', symptoms: [{ code: 'headache', intensity: 1 }] },
  { date: '2026-09-02', symptoms: [{ code: 'bloating', intensity: 1 }] },
];
const view = () => render(<StackedHistory cycles={cycles} logs={logs} energy={[]} today="2026-11-01" />);

describe('StackedHistory', () => {
  it('gives each cycle a row with a spoken summary, newest first', () => {
    view();
    const rows = screen.getAllByTestId(/^stack-row-/);
    expect(rows.map((r) => r.getAttribute('data-testid'))).toEqual(['stack-row-c', 'stack-row-b', 'stack-row-a']);
    const a = rows[2]?.getAttribute('aria-label') ?? '';
    expect(a).toContain('Cycle starting 1 Aug, 29 days');
    expect(a).toContain('5 bleed days');
    expect(a).toContain('on days 26, 27');
    expect(rows[1]?.getAttribute('aria-label')).toContain('left out of estimates: unusually long');
    expect(rows[0]?.getAttribute('aria-label')).toContain('so far');
  });
  it('starts with her most-logged symptoms picked, and the chips toggle them (three at most)', () => {
    view();
    expect(screen.getByTestId('stack-symptom-headache').getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByTestId('stack-symptom-headache'));
    expect(screen.getByTestId('stack-symptom-headache').getAttribute('aria-checked')).toBe('false');
    expect(screen.getByTestId('stack-row-a').getAttribute('aria-label')).not.toContain('headache');
  });
  it('lines up by the next period, leaving out the open cycle, and says why', () => {
    view();
    fireEvent.click(screen.getByTestId('stack-align-next'));
    expect(screen.queryByTestId('stack-row-c')).toBeNull();
    expect(screen.getByText(/no next period yet/)).toBeTruthy();
  });
  it('shows the existing symptoms caption and scrolls sideways', () => {
    view();
    expect(screen.getByText('Symptoms never change an estimate.')).toBeTruthy();
    expect(screen.getByTestId('stack-scroll')).toBeTruthy();
  });
  it('says nothing about symptoms when none are logged, and still draws the rows at 150% text', () => {
    scale.value = 1.5;
    render(<StackedHistory cycles={cycles} logs={[]} energy={[]} today="2026-11-01" />);
    expect(screen.getByTestId('stack-no-symptoms')).toBeTruthy();
    expect(screen.getAllByTestId(/^stack-row-/)).toHaveLength(3);
    scale.value = 1;
  });
  it('adds the cap marker to a long cycle summary', () => {
    const tr = (k: string, o?: Record<string, unknown>) => `${k}${o ? JSON.stringify(o) : ''}`;
    expect(rowSummary({ id: 'x', startISO: '2026-01-01', length: 75, current: false, quality: 'valid', setAside: false, shownDays: 60, hiddenDays: 15, hiddenSide: 'end', startCol: 0, period: [], spotting: [], bleedDays: 0, symptoms: [], symptomDays: {}, energy: [] }, tr)).toContain('rowHidden{"n":15}');
  });
});
