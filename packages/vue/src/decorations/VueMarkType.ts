// Adapted from react-wordgard's ReactMarkType.ts for Vue: a Vue mark is a mark's element shape (the
// core's decorations/markType.ts), registered as drawn by a component, its content a NodeContent.
import type { Component } from "vue";
import type { Elt, Mark } from "wordgard/doc";

import { type MarkShape, componentRegistry, defineMarkShape } from "@stesura/wordgard-view";

/** A Vue mark's props, for each run of an equal mark: `markProps.mark` is the document's mark. */
export type MarkComponentProps = {
  markProps: {
    mark: Mark;
    getPos: () => number;
  };
};

/** `createMarkShape`'s options. */
export type MarkShapeOptions = {
  /**
   * The component's root element, `span` by default, which plain Wordgard draws. It can't come from
   * the mark type: a mark type's own `shape` is written before the type exists.
   */
  element?: string;
};

const marks = componentRegistry<ReturnType<typeof defineMarkShape>, Component>(
  defineMarkShape,
  "Vue mark"
);

/** A mark's shape, for `Decoration.Mark.shape(MarkType, shape)` or a mark type's own `shape`. */
export const createMarkShape = (
  component: Component,
  { element = "span" }: MarkShapeOptions = {}
): MarkShape => marks.register(component, component).shape(element);

export const markComponent = (elt: Elt<unknown>) => marks.drawOf(elt);
