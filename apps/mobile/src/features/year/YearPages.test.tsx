// The year pages: one summary per page, page buttons with labels, a single page when few cycles, Reduce Motion still renders (P8-59).
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { motionTest } from '@/test/reanimated';
import { YearPages } from './YearPages';
import type { YearModel } from './yearModel';
import { pageWords, spokenPage } from './yearWords';

const hap = vi.hoisted(() => vi.fn());
vi.mock('@/ui/haptics', () => ({ haptic: hap }));
afterEach(() => { cleanup(); motionTest.reduce = false; });

const full: YearModel = { year: 2026, logged: 12, pages: [
  { kind: 'cycles', n: 12 }, { kind: 'length', median: 29, min: 26, max: 33, n: 11 }, { kind: 'period', median: 5, n: 12 },
  { kind: 'accuracy', hits: 9, total: 11, missDays: '1.4' },
  { kind: 'symptoms', items: [{ code: 'cramps', days: 14, part: 'period' }, { code: 'headache', days: 6 }] },
  { kind: 'life', items: [{ date: '2026-02-14', change: 'set', state: 'perimenopause' }] },
] };

describe('pageWords', () => {
  it('reads as her own logs, in the Insights accuracy words', async () => {
    const { default: i18n } = await import('i18next');
    const t = (k: string, p?: Record<string, unknown>) => i18n.t(k, p) as string;
    expect(pageWords(full.pages[0] as never, 2026, t).lines).toEqual(['12 cycles in 2026']);
    expect(pageWords(full.pages[1] as never, 2026, t).lines).toEqual(['Usually 29 days', 'from 26 to 33']);
    expect(pageWords(full.pages[3] as never, 2026, t).lines[0]).toBe('Your 80% period ranges have contained the actual start date 9 of 11 times.');
    const sym = pageWords(full.pages[4] as never, 2026, t);
    expect(sym.lines[0]).toBe('Cramps: 14 days, mostly in the days of your period');
    expect(sym.lines[1]).toBe('Headache: 6 days');
    expect(sym.caption).toBe('From your own logs. It does not change any estimate.');
    expect(spokenPage(pageWords(full.pages[5] as never, 2026, t))).toContain('14 Feb: Perimenopause (set)');
  });
});

describe('YearPages', () => {
  it('shows one page, moves with the buttons, and labels every control', () => {
    render(<YearPages model={full} />);
    expect(screen.getByTestId('year-page-cycles').getAttribute('aria-label')).toMatch(/^Page 1 of 6\. 12 cycles in 2026/);
    expect(screen.queryByTestId('year-page-length')).toBeNull();
    expect(screen.getByTestId('year-prev').getAttribute('aria-label')).toBe('Previous page');
    hap.mockClear();
    fireEvent.click(screen.getByTestId('year-next'));
    expect(screen.getByTestId('year-page-length').getAttribute('aria-label')).toContain('Usually 29 days. from 26 to 33');
    expect(screen.getByTestId('year-dots').getAttribute('aria-label')).toBe('Page 2 of 6');
    expect(hap).toHaveBeenCalledWith('select');
    fireEvent.click(screen.getByTestId('year-prev'));
    expect(screen.getByTestId('year-page-cycles')).toBeTruthy();
  });

  it('a single page has no page controls', () => {
    render(<YearPages model={{ year: 2026, logged: 2, pages: [{ kind: 'cycles', n: 2 }] }} />);
    expect(screen.getByTestId('year-page-cycles').getAttribute('aria-label')).toContain('2 cycles in 2026');
    expect(screen.queryByTestId('year-next')).toBeNull();
  });

  it('renders the same pages under Reduce Motion', () => {
    motionTest.reduce = true;
    render(<YearPages model={full} />);
    expect(screen.getByTestId('year-page-cycles')).toBeTruthy();
  });

  it('says so when nothing was logged', () => {
    render(<YearPages model={{ year: 2026, logged: 0, pages: [] }} />);
    expect(screen.getByTestId('year-empty').textContent).toBe('Nothing logged in 2026 yet.');
  });
});
