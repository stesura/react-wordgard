// Named after ReactWidgetType. A React mark is a mark's element shape (markType.ts), registered as
// drawn by a component. The props follow react-prosemirror's MarkComponentProps.
import {
  type AllHTMLAttributes,
  type ComponentType,
  type ReactElement,
  type ReactNode,
  type RefAttributes,
  type RefCallback,
} from "react";
import type { Elt, Mark } from "wordgard/doc";

import { type DrawProps, drawComponent } from "../helpers/refs.js";
import { type MarkShape, componentRegistry, defineMarkShape } from "@stesura/wordgard-view";

/**
 * A React mark's props, for each run of an equal mark: `markProps.mark` is the document's mark.
 */
export type MarkComponentProps<E extends Element = HTMLElement> = AllHTMLAttributes<HTMLElement> & {
  markProps: {
    mark: Mark;
    getPos: () => number;
    contentDOMRef: RefCallback<Element>;
  };
  children: ReactNode;
} & RefAttributes<E>;

/** `createMarkShape`'s options. */
export type MarkShapeOptions = {
  /**
   * The component's root element, `span` by default, which plain Wordgard draws. It can't come from
   * the mark type: a mark type's own `shape` is written before the type exists.
   */
  element?: string;
};

type Own = Pick<MarkComponentProps, "markProps" | "children">;

const marks = componentRegistry<
  ReturnType<typeof defineMarkShape>,
  (props: DrawProps<Own>) => ReactElement
>(defineMarkShape, "React mark");

/**
 * A mark's shape, for `Decoration.Mark.shape(MarkType, shape)` or a mark type's own `shape`.
 */
export const createMarkShape = <E extends Element = HTMLElement>(
  component: ComponentType<MarkComponentProps<E>>,
  { element = "span" }: MarkShapeOptions = {}
): MarkShape => marks.register(component, drawComponent(component)).shape(element);

export const drawMark = (elt: Elt<unknown>, props: DrawProps<Own>) => marks.drawOf(elt)(props);
