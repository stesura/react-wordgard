// Adapted from react-wordgard's ReactWidgetType.ts (by way of vue-wordgard's VueWidgetType.ts) for
// Svelte: a real Wordgard widget type (the core's decorations/widgetType.ts), drawn by its
// component. Its root is the widget's DOM.
import type { Component } from "svelte";
import type { Widget } from "wordgard/editor";

import { widgetRegistry } from "@stesura/wordgard-view";
import type { AnyComponent } from "../helpers/mountRoot.js";

/** A Svelte widget's props: its value, and the attributes of a node it draws, for its root. */
export type WidgetComponentProps<Param> = {
  value: Param;
  [attribute: string]: unknown;
};

/** `createWidgetType`'s spec: Wordgard's widget spec, with a component in place of `render`. */
export type WidgetTypeSpec<Param> = Omit<Widget.Spec<Param>, "render"> & {
  component: Component<WidgetComponentProps<Param>>;
  /**
   * The root `DecorationRoot` draws in the component, `span` by default. Wordgard doesn't look at a
   * widget's element, so it's the component's choice.
   */
  element?: string;
};

const widgets = widgetRegistry<AnyComponent>();

const define = <Param>({
  component,
  element,
  ...spec
}: WidgetTypeSpec<Param> & Partial<Pick<Widget.Spec<Param>, "render">>): Widget.Type<Param> =>
  widgets.define(spec, () => component, element);

/** A widget type whose widgets, `type.of(value)`, the component draws. */
export const createWidgetType: <Param>(spec: WidgetTypeSpec<Param>) => Widget.Type<Param> = define;

// For the tests comparing the view with plain Wordgard, which draws `render`.
export const createWidgetTypeWithRender: <Param>(
  spec: WidgetTypeSpec<Param> & Pick<Widget.Spec<Param>, "render">
) => Widget.Type<Param> = define;

export const widgetComponent = (widget: Widget) => {
  const component = widgets.drawOf(widget);
  if (!component) throw new Error("Not a Svelte widget");
  return { component, element: widgets.elementOf(widget) };
};
