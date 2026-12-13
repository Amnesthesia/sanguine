// Where a finger is on the month grid (P8-52): the day under it. Pure; the gesture is in PaintGrid.tsx.
/** The index of the cell at (x, y) in a grid of `count` cells in 7 columns, `width` x `height` with `rowGap` between rows; undefined outside it. */
export function cellIndexAt(x: number, y: number, o: { width: number; height: number; count: number; rowGap?: number }): number | undefined {
  const gap = o.rowGap ?? 0;
  const rows = Math.ceil(o.count / 7);
  if (o.width <= 0 || rows === 0 || x < 0 || y < 0 || x >= o.width || y >= o.height) return undefined;
  const pitch = (o.height + gap) / rows;
  const i = Math.min(rows - 1, Math.floor(y / pitch)) * 7 + Math.min(6, Math.floor(x / (o.width / 7)));
  return i < o.count ? i : undefined;
}
