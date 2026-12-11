// Adapted from react-wordgard's ReactWidgetType.ts for Vue: a real Wordgard widget type (the core's
// decorations/widgetType.ts), drawn by its component in the editor's Vue tree. Its root is the
// widget's DOM: the component may re-render inside it, but not swap it.
import { type Component, h } from "vue";
import type { Widget } from "wordgard/editor";

import { widgetRegistry } from "@stesura/wordgard-view";

/** A Vue widget's props, besides the attributes of a node it draws, which fall through. */
export type WidgetComponentProps<Param> = {
  value: Param;
};

/** `createWidgetType`'s spec: Wordgard's widget spec, with a component in place of `render`. */
export type WidgetTypeSpec<Param> = Omit<Widget.Spec<Param>, "render"> & {
  /** Declares the `value` prop. */
  component: Component;
  /**
   * The root `DecorationRoot` draws in the component, `span` by default. Wordgard doesn't look at a
   * widget's element, so it's the component's choice.
   */
  element?: string;
};

const widgets = widgetRegistry<Component>();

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

// The widget's component, with `attrs` for its root.
export const drawWidget = (widget: Widget, attrs: Record<string, string>) => {
  const component = widgets.drawOf(widget);
  return component ? h(component, { ...attrs, value: widget.value }) : null;
};

// The root a Vue widget's DecorationRoot draws.
export const widgetElement = widgets.elementOf;
