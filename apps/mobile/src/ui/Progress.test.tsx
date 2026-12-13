import '@/i18n';
import { cleanup, render, screen } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Progress, StageProgress } from './Progress';

let announce: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  announce = vi.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('Progress (P8-56)', () => {
  it('is a progress bar with its value when the total is known', () => {
    render(<Progress label="Encrypting" done={30} total={120} />);
    const bar = screen.getByRole('progressbar', { name: 'Encrypting' });
    expect(bar.getAttribute('aria-valuenow')).toBe('25');
    expect(bar.getAttribute('aria-valuemin')).toBe('0');
    expect(bar.getAttribute('aria-valuemax')).toBe('100');
  });
  it('has no value when the total is not known, only the stage word', () => {
    render(<Progress label="Working out estimates" />);
    expect(screen.getByRole('progressbar', { name: 'Working out estimates' }).getAttribute('aria-valuenow')).toBeNull();
  });
  it('announces completion once', () => {
    const { rerender } = render(<Progress label="Done" complete />);
    rerender(<Progress label="Done" complete />);
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith('Done');
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('100');
  });
  it('shows the footer slot under the bar', () => {
    render(<Progress label="Reading the file" footer={<span>tidbit goes here</span>} />);
    expect(screen.getByText('tidbit goes here')).toBeTruthy();
  });
  it('words a stage with its numbers', () => {
    render(<StageProgress state={{ stage: 'types', done: 2, total: 5 }} />);
    expect(screen.getByRole('progressbar', { name: '2 of 5 types' }).getAttribute('aria-valuenow')).toBe('40');
  });
  it('an unknown stage reads Working', () => {
    render(<StageProgress state={{ stage: 'nonsense' }} />);
    expect(screen.getByRole('progressbar', { name: 'Working' })).toBeTruthy();
  });
});
