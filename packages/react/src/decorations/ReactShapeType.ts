// Named after ReactWidgetType. A React shape is a real Wordgard `Elt` (shapeType.ts), registered as
// drawn by a component. The props follow react-prosemirror's node views (`nodeProps`,
// `contentDOMRef`, a forwarded ref).
import {
  type AllHTMLAttributes,
  type ComponentType,
  type ReactElement,
  type ReactNode,
  type RefAttributes,
  type RefCallback,
} from "react";
import type { Node as DocNode, Elt } from "wordgard/doc";

import { type DrawProps, drawComponent } from "../helpers/refs.js";
import { type ComponentShape, componentRegistry, defineShape } from "@stesura/wordgard-view";

/**
 * A React shape's props: `nodeProps`, the content as `children`, and Wordgard's attributes and
 * `ref` for its root. The content goes in the `contentDOMRef` element, else in the root; in an
 * atom, `children` is empty and a `contentDOMRef` throws. With `<DecorationRoot>` as the root, the
 * attributes and `ref` are taken care of; a root drawn by hand spreads them onto itself (see [A
 * root drawn by hand](https://github.com/stesura/react-wordgard#a-root-drawn-by-hand)).
 */
export type ShapeComponentProps<E extends Element = HTMLElement> =
  AllHTMLAttributes<HTMLElement> & {
    nodeProps: {
      node: DocNode;
      getPos: () => number;
      contentDOMRef: RefCallback<Element>;
    };
    children: ReactNode;
  } & RefAttributes<E>;

/**
 * What `createShape` returns: for `Decoration.Tag.shape`, a node's shape, its root the node type's
 * own outer element, an atom where the type's shape is. `of` gives the shape with `element` for its
 * root: for `Decoration.Point.shape`, or a root other than the type's.
 */
export type ReactShape = ComponentShape;

type Own = Pick<ShapeComponentProps, "nodeProps" | "children">;

const shapes = componentRegistry<
  ReturnType<typeof defineShape>,
  (props: DrawProps<Own>) => ReactElement
>(defineShape, "React shape");

/**
 * A node's shape, for `Decoration.Tag.shape(NodeType, shape)`. `shape.of(element)` is the shape
 * with another root element, also for `Decoration.Point.shape`.
 */
export const createShape = <E extends Element = HTMLElement>(
  component: ComponentType<ShapeComponentProps<E>>
): ReactShape => shapes.register(component, drawComponent(component)).shape;

export const drawShape = (elt: Elt<unknown>, props: DrawProps<Own>) => shapes.drawOf(elt)(props);
