import { describe, expect, it } from 'vitest';
import { cellIndexAt } from './cellIndex';

const o = { width: 700, height: 5 * 56 + 4 * 4, count: 35, rowGap: 4 };
describe('cellIndexAt', () => {
  it('finds the column and the row', () => {
    expect(cellIndexAt(5, 5, o)).toBe(0);
    expect(cellIndexAt(699, 5, o)).toBe(6);
    expect(cellIndexAt(250, 70, o)).toBe(7 + 2);
    expect(cellIndexAt(650, o.height - 2, o)).toBe(34);
  });
  it('is undefined outside the grid', () => {
    expect(cellIndexAt(-1, 5, o)).toBeUndefined();
    expect(cellIndexAt(5, o.height, o)).toBeUndefined();
    expect(cellIndexAt(700, 5, o)).toBeUndefined();
    expect(cellIndexAt(5, 5, { ...o, width: 0 })).toBeUndefined();
  });
});
