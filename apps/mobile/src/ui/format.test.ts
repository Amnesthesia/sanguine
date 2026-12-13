import { describe, expect, it } from 'vitest';
import { formatDateLong, formatDay, formatDayYear, formatLong, formatMonthName, formatMonthYear, formatRange, formatWeekday, setFormatLanguage, setFormatLocale } from './format';

describe('format', () => {
  it('days and long dates in en-AU', () => {
    expect(formatDay('2026-10-10')).toBe('10 Oct');
    expect(formatLong('2026-10-10')).toBe('Saturday 10 October');
    expect(formatWeekday('2026-10-14')).toBe('Wednesday');
  });
  it('ranges: same month, across months, single day', () => {
    expect(formatRange('2026-11-12', '2026-11-17')).toBe('12–17 Nov');
    expect(formatRange('2026-10-27', '2026-11-02')).toBe('27 Oct – 2 Nov');
    expect(formatRange('2026-10-27', '2026-10-27')).toBe('27 Oct');
  });
  it('September is Sep, as in the product copy', () => {
    expect(formatDay('2026-09-30')).toBe('30 Sep');
    expect(formatRange('2026-09-28', '2026-10-02')).toBe('28 Sep – 2 Oct');
  });
  it('is not shifted by the machine time zone (UTC maths)', () => {
    expect(formatDay('2026-01-01')).toBe('1 Jan');
    expect(formatDay('2026-12-31')).toBe('31 Dec');
  });
});

describe('format by locale (PLAN.md §6.4)', () => {
  it('en-US puts the month first, en-GB and en-AU the day first', () => {
    try {
      setFormatLocale('en-US');
      expect(formatDay('2026-10-10')).toBe('Oct 10');
      expect(formatDayYear('2026-10-10')).toBe('Oct 10, 2026');
      expect(formatRange('2026-11-12', '2026-11-17')).toBe('Nov 12–17');
      expect(formatRange('2026-10-27', '2026-11-02')).toBe('Oct 27 – Nov 2');
      expect(formatLong('2026-10-10')).toBe('Saturday, October 10');
      expect(formatMonthYear('2026-10-01')).toBe('October 2026');
      setFormatLocale('en-GB');
      expect(formatDay('2026-10-10')).toBe('10 Oct');
      expect(formatLong('2026-10-10')).toBe('Saturday 10 October');
    } finally {
      setFormatLocale('en-AU');
    }
    expect(formatLong('2026-10-10')).toBe('Saturday 10 October');
  });
});

describe('format in a translated language (D-164)', () => {
  it('writes Swedish dates with Intl, and a range names both ends', () => {
    try {
      setFormatLanguage('sv');
      expect(formatDay('2026-10-10')).toBe('10 okt.');
      expect(formatDayYear('2026-10-10')).toBe('10 okt. 2026');
      expect(formatLong('2026-10-10')).toBe('lördag 10 oktober');
      expect(formatMonthYear('2026-10-01')).toBe('oktober 2026');
      expect(formatMonthName('2026-10-01')).toBe('oktober');
      expect(formatDateLong('2026-10-03')).toBe('3 oktober 2026');
      expect(formatRange('2026-11-12', '2026-11-17')).toBe('12 nov. – 17 nov.');
      expect(formatRange('2026-11-12', '2026-11-12')).toBe('12 nov.');
    } finally {
      setFormatLanguage(null);
    }
  });
  it('English keeps its fixed forms, whatever the English variant', () => {
    setFormatLanguage('en');
    expect(formatDay('2026-09-30')).toBe('30 Sep');
    expect(formatMonthName('2026-09-01')).toBe('September');
    expect(formatDateLong('2026-10-03')).toBe('3 October 2026');
  });
});
