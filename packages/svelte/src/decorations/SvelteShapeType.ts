// Adapted from react-wordgard's ReactShapeType.ts (by way of vue-wordgard's VueShapeType.ts) for
// Svelte: a Svelte shape is a real Wordgard `Elt` (the core's decorations/shapeType.ts), registered
// as drawn by a component.
import type { Component } from "svelte";
import type { Attachment } from "svelte/attachments";
import type { Node as DocNode, Elt } from "wordgard/doc";

import { type ComponentShape, componentRegistry, defineShape } from "@stesura/wordgard-view";
import type { AnyComponent } from "../helpers/mountRoot.js";

/**
 * A Svelte shape's props: the node and its position (to call in handlers and effects),
 * `contentDOMRef` to attach to the content element (left empty: the node's content goes there),
 * and Wordgard's attributes, to spread on the root (`{...rest}`).
 */
export type ShapeComponentProps = {
  nodeProps: {
    node: DocNode;
    getPos: () => number;
  };
  contentDOMRef: Attachment<Element>;
  [attribute: string]: unknown;
};

/**
 * What `createShape` returns: for `Decoration.Tag.shape`, a node's shape, its root the node type's
 * own outer element, an atom where the type's shape is. `of` gives the shape with `element` for its
 * root: for `Decoration.Point.shape`, or a root other than the type's.
 */
export type SvelteShape = ComponentShape;

const shapes = componentRegistry<ReturnType<typeof defineShape>, AnyComponent>(
  defineShape,
  "Svelte shape"
);

/**
 * A node's shape, for `Decoration.Tag.shape(NodeType, shape)`. `shape.of(element)` is the shape
 * with another root element, also for `Decoration.Point.shape`.
 */
export const createShape = (component: Component<ShapeComponentProps>): SvelteShape =>
  shapes.register(component, component).shape;

export const shapeComponent = (elt: Elt<unknown>) => shapes.drawOf(elt);
