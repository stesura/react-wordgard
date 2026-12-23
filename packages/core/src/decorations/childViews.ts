// The views a plot's content is laid out as (iterDeco), which each renderer draws.
import type { Mark, Node } from "wordgard/doc";
import type { Decoration, Widget } from "wordgard/editor";

import type { DecoElt } from "../wordgardInternals.js";
import { documentMark, renderMarkWrapper } from "./DecoIterator.js";
import { isComponentMark } from "./markType.js";

export type NodeView = {
  type: "node";
  node: Node;
  // Its React key, from ReactKeys.
  key: string;
  shape: Decoration.Shape;
  // The plot's content, laid out on its own, or null when its shape has no hole.
  children: readonly ChildView[] | null;
};

// `key` follows where it starts (iterDeco's spanKeys), or is the one React
// committed around a composition. `mark` is a React mark's, from the document.
export type WrapperChildView = {
  type: "wrapper";
  elt: DecoElt;
  spanning: boolean;
  children: ChildView[];
  key: string;
  mark?: Mark;
};

// A text run's `key` follows where it starts, as a wrapper's does.
export type TextChildView = { type: "text"; text: string; key: string };

// A point widget. React draws a React widget, and nothing for the others:
// ReactDocTile renders or reuses their DOM. A React point widget has a key that
// follows its position, `offset` in the plot's content.
export type WidgetChildView = {
  type: "widget";
  widget: Widget;
  side: number;
  key?: string;
  offset?: number;
};

export type ChildView =
  | NodeView
  | TextChildView
  | WrapperChildView
  // The `<img class="wg-buffer">` at the start (-1) or end (1) of an inline plot.
  | { type: "buffer"; side: -1 | 1 }
  | WidgetChildView
  // The browser's text node during a composition (ContentUpdate.composition):
  // React keeps `rendered` there, what it last committed, or draws nothing.
  | { type: "composition"; key: string; rendered: string | null }
  | { type: "trailingHack" };

// A wrapper to open: a mark's, or one the DOM already has (with the key React
// gave it).
export type WrapperView = {
  readonly elt: DecoElt;
  readonly spanning: boolean;
  readonly key?: string;
  readonly mark?: Mark;
};

// Where a composition sits in a plot's content, as offsets in it, and the
// wrappers around it. Like Wordgard, those are the ones the browser's node sits
// in, not its marks', or, for `cursor` (typing with marks and no text yet), the
// marks' around a buffer.
export type CompositionLayout = {
  readonly from: number;
  readonly to: number;
  readonly wrappers: readonly WrapperView[];
  readonly cursor: boolean;
};

// The wrappers of the marks the cursor types with (ContentUpdate.composition
// opens only those with an element).
export const cursorWrappers = (marks: Mark.Set): WrapperView[] =>
  marks
    .filter((mark) => mark.type.element)
    .map((mark) => wrapperView(renderMarkWrapper(mark), mark.type.spanning, mark));

// A React mark's component gets its mark, and draws only runs of it.
export const wrapperView = (
  elt: DecoElt,
  spanning: boolean,
  mark: Mark | undefined
): WrapperView =>
  mark && isComponentMark(elt) ? { elt, spanning, mark: documentMark(mark) } : { elt, spanning };

// What a wrapper's key may pass to another wrapper with: its tag, and a React
// mark's type, which draws another component. Not its attributes, whose change
// is a patch.
export const wrapperBase = ({ elt, mark }: { elt: DecoElt; mark?: Mark | undefined }) =>
  mark ? `${elt.tagName}:${mark.type.name}` : elt.tagName;

export const sameMark = (a: Mark | undefined, b: Mark | undefined) =>
  a == b || (!!a && !!b && a.eq(b));

// Whether a view is a wrapper holding nothing but node views.
export const wrapsNodes = (view: ChildView): view is WrapperChildView =>
  view.type == "wrapper" && view.children.every((child) => child.type == "node");
