// A list of views drawn once and kept: what stands for React's memo around ChildNodeViews.
import type { VNode } from "vue";

import { type ChildView, shapeOf } from "@stesura/wordgard-view";

// A list's vnodes as last drawn, and its shape.
export type DrawnList = { readonly shape: object; readonly vnodes: VNode[] };

const kept: readonly never[] = [];

// The vnodes of a list, `last`'s while the list keeps its shape (iterDeco's
// shapeOf): Vue skips a vnode it already drew, so only the nodes whose cell
// changed render, from their cells. Vue would clone a mounted vnode given
// again, unless it has a `memo` (an internal: v-memo's way to reuse one).
// Only for a list drawn in the same place as `last`.
export const drawList = (
  views: readonly ChildView[],
  last: DrawnList | null,
  render: (views: readonly ChildView[]) => VNode[]
): DrawnList => {
  const shape = shapeOf(views);
  if (last?.shape == shape) return last;
  const vnodes = render(views);
  for (const vnode of vnodes) Reflect.set(vnode, "memo", kept);
  return { shape, vnodes };
};
