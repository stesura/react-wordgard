// Adapted from react-wordgard's ReactWrapperType.ts for Vue: a Vue wrapper is a real Wordgard `Elt`
// with a hole (the core's decorations/wrapperType.ts), registered as drawn by a component, which
// draws what it wraps as a WrappedNode.
import type { Component } from "vue";
import type { Node as DocNode, Elt } from "wordgard/doc";

import { componentRegistry, defineWrapper } from "@stesura/wordgard-view";

/** A Vue wrapper's props, as a shape's. What it wraps is a `WrappedNode`. */
export type WrapperComponentProps = {
  nodeProps: {
    node: DocNode;
    getPos: () => number;
  };
};

/** `createWrapper`'s options. */
export type WrapperOptions = {
  /**
   * The component's root element, `div` by default: `target` selectors match it, and plain Wordgard
   * draws it. `span` around an inline node.
   */
  element?: string;
};

const wrappers = componentRegistry<ReturnType<typeof defineWrapper>, Component>(
  defineWrapper,
  "Vue wrapper"
);

/** A wrapper, for `Decoration.Tag.wrapper` and `Decoration.Point.wrapper`. */
export const createWrapper = (
  component: Component,
  { element = "div" }: WrapperOptions = {}
): Elt => wrappers.register(component, component).elt(element);

export const wrapperComponent = (elt: Elt<unknown>) => wrappers.drawOf(elt);
