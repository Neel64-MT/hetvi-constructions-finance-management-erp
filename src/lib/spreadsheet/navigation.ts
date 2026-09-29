/**
 * Ctrl+Arrow target (Excel semantics): inside a block of filled cells jump to its last
 * filled cell; otherwise jump to the next filled cell, or the sheet edge if there is none.
 */
export function jumpTarget(
  filled: (row: number, col: number) => boolean,
  row: number,
  col: number,
  dRow: number,
  dCol: number,
  maxRow: number,
  maxCol: number,
): { row: number; col: number } {
  const inside = (r: number, c: number) => r >= 0 && c >= 0 && r <= maxRow && c <= maxCol
  let r = row + dRow
  let c = col + dCol
  if (!inside(r, c)) return { row, col }
  if (filled(row, col) && filled(r, c)) {
    while (inside(r + dRow, c + dCol) && filled(r + dRow, c + dCol)) {
      r += dRow
      c += dCol
    }
    return { row: r, col: c }
  }
  while (inside(r, c) && !filled(r, c)) {
    if (!inside(r + dRow, c + dCol)) return { row: r, col: c }
    r += dRow
    c += dCol
  }
  return { row: r, col: c }
}
