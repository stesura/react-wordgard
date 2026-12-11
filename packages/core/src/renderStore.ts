// Named after our react-prosemirror fork's RenderStoreContext, rewritten for Wordgard: one object
// per content element, which the doc tile writes inside the flush. No longer a React context:
// nothing read it from one, and the cells are the renderer's to use.
import type { NodeView } from "./decorations/childViews.js";
import type { ReactKeys } from "./reactKeys.js";

// A node view's place in its list, kept while the node keeps its key there
// (keepSame, in sameViews.ts). Its component (DefaultNodeView) reads its view from
// it and listens to it, so a list whose shape didn't change isn't rendered
// again for one of its nodes to be.
export type NodeCell = {
  view: NodeView;
  listener: (() => void) | null;
};

export type RenderStore = {
  readonly keys: ReactKeys;
  // Views laid out for cells, given to them at the next commit. Kept through a
  // refused update or a render error: the layouts that update wrote stay.
  readonly pending: Map<NodeCell, NodeView>;
};

const cells = new WeakMap<NodeView, NodeCell>();

export const cellOf = (view: NodeView) => {
  let cell = cells.get(view);
  if (!cell) cells.set(view, (cell = { view, listener: null }));
  return cell;
};

// `view` takes the place of `old`, its node's view in the last layout.
export const moveCell = (store: RenderStore, old: NodeView, view: NodeView) => {
  const cell = cellOf(old);
  cells.set(view, cell);
  if (cell.view == view) store.pending.delete(cell);
  else store.pending.set(cell, view);
};

// Gives the cells their views, inside the commit. Returns what takes them
// back, for an update the renderer refused.
export const publishCells = (store: RenderStore) => {
  const before: [NodeCell, NodeView][] = [];
  for (const [cell, view] of store.pending) {
    before.push([cell, cell.view]);
    cell.view = view;
    cell.listener?.();
  }
  return () => {
    for (const [cell, view] of before) cell.view = view;
  };
};
