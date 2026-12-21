/** Pure helpers for drag and drop: reordering, moving between lists, hit testing and file matching. */

/** A copy of `list` with the item at `from` moved to `to`. Out-of-range indexes are clamped. */
export function reorder<T>(list: readonly T[], from: number, to: number): T[] {
  const result = [...list];
  if (from < 0 || from >= list.length) return result;
  const [item] = result.splice(from, 1);
  result.splice(Math.max(0, Math.min(to, result.length)), 0, item);
  return result;
}

/** Moves an item from one list to another, returning copies of both. */
export function moveBetween<T>(source: readonly T[], target: readonly T[], from: number, to: number): { source: T[]; target: T[] } {
  if (from < 0 || from >= source.length) return { source: [...source], target: [...target] };
  const nextSource = [...source];
  const [item] = nextSource.splice(from, 1);
  const nextTarget = [...target];
  nextTarget.splice(Math.max(0, Math.min(to, nextTarget.length)), 0, item);
  return { source: nextSource, target: nextTarget };
}

export interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

/**
 * The index the dragged item should take for a pointer at `pos` along the
 * axis: the number of other items whose midpoint the pointer has passed.
 */
export function targetIndex(boxes: Box[], from: number, pos: number, axis: "x" | "y" = "y"): number {
  let index = 0;
  boxes.forEach((box, i) => {
    if (i === from) return;
    const mid = axis === "y" ? box.top + box.height / 2 : box.left + box.width / 2;
    if (pos > mid) index++;
  });
  return index;
}

/** Whether a file matches an accept list such as ["image/*", ".csv", "application/pdf"]. Empty accepts anything. */
export function fileAccepted(file: { name: string; type: string }, accept: string[]): boolean {
  if (accept.length === 0) return true;
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return accept.some((rule) => {
    const r = rule.trim().toLowerCase();
    if (r.startsWith(".")) return name.endsWith(r);
    if (r.endsWith("/*")) return type.startsWith(r.slice(0, -1));
    return type === r;
  });
}
