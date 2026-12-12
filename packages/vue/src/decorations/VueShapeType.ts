// Adapted from react-wordgard's ReactShapeType.ts for Vue: a Vue shape is a real Wordgard `Elt`
// (the core's decorations/shapeType.ts), registered as drawn by a component. Wordgard's attributes
// reach the component's root through DecorationRoot, so there's no ref to forward; its content is a
// NodeContent.
import type { Component } from "vue";
import type { Node as DocNode, Elt } from "wordgard/doc";

import { type ComponentShape, componentRegistry, defineShape } from "@stesura/wordgard-view";

/**
 * A Vue shape's props: the node, and its position (to call in handlers and effects). Wordgard's
 * attributes go to its root through `DecorationRoot` (or `useDecorationAttrs`). Its content goes in
 * a `NodeContent`.
 */
export type ShapeComponentProps = {
  nodeProps: {
    node: DocNode;
    getPos: () => number;
  };
};

/**
 * What `createShape` returns: for `Decoration.Tag.shape`, a node's shape, its root the node type's
 * own outer element, an atom where the type's shape is. `of` gives the shape with `element` for its
 * root: for `Decoration.Point.shape`, or a root other than the type's.
 */
export type VueShape = ComponentShape;

const shapes = componentRegistry<ReturnType<typeof defineShape>, Component>(
  defineShape,
  "Vue shape"
);

/**
 * A node's shape, for `Decoration.Tag.shape(NodeType, shape)`. `shape.of(element)` is the shape
 * with another root element, also for `Decoration.Point.shape`. The component declares the
 * `nodeProps` prop.
 */
export const createShape = (component: Component): VueShape =>
  shapes.register(component, component).shape;

export const shapeComponent = (elt: Elt<unknown>) => shapes.drawOf(elt);
