// Split from DefaultNodeView, without a framework: what each part of a node's decorated shape is
// drawn as, and the checks on it, the same for every renderer. Each one's DefaultNodeView draws the
// part with its own views.
import { Attributes, Elt, type Node } from "wordgard/doc";
import type { Widget } from "wordgard/editor";

import { type DecoElt, TileFlag } from "../wordgardInternals.js";
import type { Words } from "../words.js";
import { isComponentShape, shapeAttributes } from "./shapeType.js";
import { attributedWidget, isComponentWidget } from "./widgetType.js";
import { isComponentWrapper } from "./wrapperType.js";

// The elements Wordgard doesn't give contenteditable="false" to an uneditable
// element shape.
export const VOID = /^(br|hr|img|input|wbr)$/i;

// buildNodeShape's rule: in editable content, the outermost element without a
// content hole becomes uneditable, unless it's a void element, and so does
// what it holds. `flag` is the tile's Uneditable flag.
export const uneditable = (shape: DecoElt, inEditable: boolean) => {
  if (!inEditable || shape.hasContent) return { shape, inEditable, flag: 0 };
  const attr = Attributes.get(shape.attrs, "contenteditable");
  let flag = attr == "false" ? TileFlag.Uneditable : 0;
  if (attr == null && !VOID.test(shape.tagName)) {
    shape = Elt.create(
      shape.tagName,
      Attributes.merge(shape.attrs, ["contenteditable", "false"]),
      shape.children
    );
    flag = TileFlag.Uneditable;
  }
  return { shape, inEditable: false, flag };
};

export type ShapePart =
  // A component widget drawing the node, the attributes Wordgard added to it for its root.
  | { readonly kind: "widget"; readonly widget: Widget; readonly attrs: Attributes }
  // A component shape or wrapper, or an element Wordgard draws, with whether
  // what's inside it is editable.
  | {
      readonly kind: "shape" | "wrapper" | "element";
      readonly elt: DecoElt;
      readonly inEditable: boolean;
    };

export const shapePart = (shape: DecoElt, inEditable: boolean, words: Words): ShapePart => {
  const { shape: elt, inEditable: inner } = uneditable(shape, inEditable);
  const widget = attributedWidget(shape);
  if (widget) return { kind: "widget", widget, attrs: shapeAttributes(elt) };
  if (isComponentShape(elt)) {
    // Wordgard fills a wrapper's hole with what it wraps, which a component
    // shape would drop.
    if (elt.children.length > 1 || elt.children.some((child) => child !== 0))
      throw new Error(`A ${words.name} shape can't wrap: use createWrapper`);
    return { kind: "shape", elt, inEditable: inner };
  }
  return { kind: isComponentWrapper(elt) ? "wrapper" : "element", elt, inEditable: inner };
};

// What a component wrapper wraps: its hole holds one element or component
// widget, whose root the wrapper's tiles are built down to. A native widget's
// DOM is placed after the commit, where the framework drew nothing: there'd be
// no telling where the component put what it wraps.
export const wrappedPart = (wrapper: DecoElt, node: Node, words: Words): DecoElt | Widget => {
  const [child, ...rest] = wrapper.children;
  const { name } = words;
  if (child === 0) throw new Error(`A ${name} wrapper isn't a shape: use createShape`);
  if (rest.length || child === undefined || typeof child == "string")
    throw new Error(`A ${name} wrapper's hole holds one element or widget`);
  if (child instanceof Elt) return child;
  if (!isComponentWidget(child))
    throw new Error(
      `A ${name} wrapper can't wrap a native widget: draw ${node.name} with a ${name} widget`
    );
  return child;
};

// Wordgard draws a node selection as a class on the node's shape: on its outer
// element (a widget-drawn node gets one around it), or inside a wrapper a point
// decoration added after it.
export const shapeSelected = (shape: DecoElt): boolean =>
  (Attributes.get(shape.attrs, "class") ?? "").split(" ").includes("wg-selected-node") ||
  shape.children.some((child) => child instanceof Elt && shapeSelected(child));
