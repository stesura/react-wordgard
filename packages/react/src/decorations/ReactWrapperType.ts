// Named after ReactWidgetType. A React wrapper is a real Wordgard `Elt` with a hole
// (wrapperType.ts), registered as drawn by a component.
import {
  type AllHTMLAttributes,
  type ComponentType,
  type HTMLProps,
  type ReactElement,
  type ReactNode,
  type RefAttributes,
  type RefCallback,
  createElement,
} from "react";
import type { Node as DocNode, Elt } from "wordgard/doc";

import { takesRef } from "../helpers/refs.js";
import { componentRegistry, defineWrapper } from "@stesura/wordgard-view";

/**
 * A React wrapper's props: as a shape's, without `contentDOMRef`. `children` is what it wraps.
 */
export type WrapperComponentProps<E extends Element = HTMLElement> =
  AllHTMLAttributes<HTMLElement> & {
    nodeProps: {
      node: DocNode;
      getPos: () => number;
    };
    children: ReactNode;
  } & RefAttributes<E>;

/** `createWrapper`'s options. */
export type WrapperOptions = {
  /**
   * The component's root element, `div` by default: `target` selectors match it, and plain Wordgard
   * draws it. `span` around an inline node.
   */
  element?: string;
};

type DrawProps = {
  attrs: HTMLProps<HTMLElement>;
  nodeProps: WrapperComponentProps["nodeProps"];
  children: ReactNode;
  ref: RefCallback<Element>;
};

const wrappers = componentRegistry<
  ReturnType<typeof defineWrapper>,
  (props: DrawProps) => ReactElement
>(defineWrapper, "React wrapper");

/** A wrapper, for `Decoration.Tag.wrapper` and `Decoration.Point.wrapper`. */
export const createWrapper = <E extends Element = HTMLElement>(
  component: ComponentType<WrapperComponentProps<E>>,
  { element = "div" }: WrapperOptions = {}
): Elt =>
  wrappers
    .register(component, ({ attrs, nodeProps, children, ref }) =>
      createElement(component, {
        ...attrs,
        ref: takesRef(component) ? ref : undefined,
        nodeProps,
        children,
      })
    )
    .elt(element);

export const drawWrapper = (elt: Elt<unknown>, props: DrawProps) => wrappers.drawOf(elt)(props);
