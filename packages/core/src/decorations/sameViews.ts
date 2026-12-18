// Which views draw the same, so a renderer skips them: a plot laid out again
// keeps the views of what didn't change.
import { Elt } from "wordgard/doc";

import { type RenderStore, moveCell } from "../renderStore.js";
import { childViewKeys } from "../reactKeys.js";
import { type ChildView, type NodeView, sameMark } from "./childViews.js";
import { isComponentWidget } from "./widgetType.js";

// Whether React can skip a node view: it would draw the same thing.
export const sameNodeView = (a: NodeView, b: NodeView) =>
  a == b || (a.node == b.node && a.children == b.children && a.shape.eq(b.shape));

// Whether two views draw the same thing.
const sameView = (view: ChildView, other: ChildView): boolean => {
  if (view == other) return true;
  switch (view.type) {
    case "node":
      return other.type == "node" && view.key == other.key && sameNodeView(view, other);
    case "text":
      return other.type == "text" && view.key == other.key && view.text == other.text;
    case "wrapper":
      return (
        other.type == "wrapper" &&
        view.key == other.key &&
        view.spanning == other.spanning &&
        view.elt.eq(other.elt) &&
        sameMark(view.mark, other.mark) &&
        view.children.length == other.children.length &&
        view.children.every((child, i) => {
          const match = other.children[i];
          return !!match && sameView(child, match);
        })
      );
    case "buffer":
      return other.type == "buffer" && view.side == other.side;
    case "widget":
      return (
        other.type == "widget" &&
        view.side == other.side &&
        view.key == other.key &&
        view.offset == other.offset &&
        view.widget.eq(other.widget)
      );
    case "composition":
      return (
        other.type == "composition" && view.key == other.key && view.rendered == other.rendered
      );
    case "trailingHack":
      return other.type == "trailingHack";
  }
};

// What makes a list draw as before: the same keys, each for the same view or
// for a node that kept its cell (moveCell). A list whose shape is another's
// last one's shares it.
const shapes = new WeakMap<readonly ChildView[], object>();

export const shapeOf = (views: readonly ChildView[]) => shapes.get(views) ?? views;

type Ends = { readonly head: number; readonly tail: number };

const noEnds: Ends = { head: 0, tail: 0 };

// A plot's content laid out again, keeping the old view of each child that
// draws the same, matched by its React key (which React keeps the component
// for), and the old list when they all do. A wrapper that changed keeps the
// children that didn't. React then skips what's kept (the views' memos): a
// plot can change while its content doesn't (a paragraph's alignment, a mark
// on its tag), and typing changes one text run of a paragraph. A node that
// keeps its key keeps its cell, so a list whose shape is the same isn't drawn
// again for it. `after` holds `before`'s first `head` and last `tail` views
// (iterDeco's unchanged ends, all nodes): only the middle is matched. Writes
// what it keeps into `after`.
export const keepSame = (
  store: RenderStore,
  before: readonly ChildView[],
  after: ChildView[],
  { head, tail }: Ends = noEnds
): readonly ChildView[] => {
  const whole = !head && !tail;
  const old = new Map(
    childViewKeys(whole ? before : before.slice(head, before.length - tail)).map(
      ({ view, key }) => [key, view]
    )
  );
  let changed = before.length != after.length;
  let sameShape = !changed;
  childViewKeys(whole ? after : after.slice(head, after.length - tail)).forEach(
    ({ view, key }, at) => {
      const i = head + at;
      const match = old.get(key);
      let found = view;
      if (match && sameView(match, view)) found = match;
      else if (
        match?.type == "wrapper" &&
        view.type == "wrapper" &&
        match.elt.eq(view.elt) &&
        sameMark(match.mark, view.mark)
      )
        keepSame(store, match.children, view.children);
      if (match?.type == "node" && found.type == "node") {
        moveCell(store, match, found);
        // Vue's list draws nothing for a native widget's node.
        if (isNative(match) != isNative(found)) sameShape = false;
      }
      if (found != before[i]) {
        changed = true;
        if (found.type != "node" || match != before[i]) sameShape = false;
      }
      after[i] = found;
    }
  );
  if (!changed) {
    shapes.set(after, shapeOf(before));
    return before;
  }
  if (sameShape) shapes.set(after, shapeOf(before));
  return after;
};

// A node a native widget draws, which no component draws.
const isNative = ({ shape }: NodeView) => !(shape instanceof Elt) && !isComponentWidget(shape);
