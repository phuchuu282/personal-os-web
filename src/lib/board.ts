import type { Item } from "./data";
export type Move = {
  action: "move";
  id: string;
  status: string;
  /** The task that comes right after it; null puts it at the end. */
  before: string | null;
};
/** Halving the gap between two neighbours works this far down before digits run out. */
const smallestGap = 1e-6;
/**
 * The new order values that carry out a move, or null when it makes no sense any more.
 * Normally only the moved task changes, so that moves made on two devices rarely clash.
 * `items` has to be sorted.
 */
export function ordersAfterMove(
  items: (Item & { order: number })[],
  m: Move,
): Map<string, number> | null {
  const task = items.find((i) => i.id === m.id);
  // Tasks without a project share one board, where project is "".
  if (!task || task.kind !== "task") return null;
  const column = items.filter(
    (i) =>
      i.kind === "task" &&
      i.project === task.project &&
      i.status === m.status &&
      i.id !== m.id,
  );
  const index =
    m.before === null
      ? column.length
      : column.findIndex((i) => i.id === m.before);
  if (index < 0) return null;
  const above = column[index - 1],
    below = column[index];
  if (!above && !below) return new Map([[m.id, task.order]]);
  if (!above) return new Map([[m.id, below.order - 1]]);
  if (!below) return new Map([[m.id, above.order + 1]]);
  if (below.order - above.order > smallestGap)
    return new Map([[m.id, (above.order + below.order) / 2]]);
  // No room left between the two: number the whole column anew.
  const ids = column.map((i) => i.id);
  ids.splice(index, 0, m.id);
  return new Map(ids.map((id, n) => [id, column[0].order + n]));
}
