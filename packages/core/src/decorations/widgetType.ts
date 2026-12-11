// Split from ReactWidgetType.ts, without React: a widget type a component draws is a real Wordgard
// widget type (Widget.define, same spec). Its root, which the component gives the view, is the
// widget's DOM.
import { Attributes, Elt } from "wordgard/doc";
import { Widget } from "wordgard/editor";

import { stopsEvent } from "./decorationHandlers.js";
import { reserved } from "./shapeType.js";

const drawn = new WeakSet<Widget.Type<unknown>>();

// A widget type a component draws: its components' useStopEvent are asked
// first, then the spec's `propagateEvent`.
const defineWidgetType = <Param>({
  propagateEvent,
  ...spec
}: Widget.Spec<Param>): Widget.Type<Param> => {
  const type = Widget.define<Param>({
    ...spec,
    propagateEvent: (event) =>
      !stopsEvent(event) &&
      (typeof propagateEvent == "function" ? propagateEvent(event) : propagateEvent !== false),
  });
  drawn.add(type);
  return type;
};

// Widget.define needs a `render`, which a renderer never calls: only plain
// Wordgard, given a component widget, draws this.
const placeholder = () => document.createElement("span");

type SpecWithoutRender<Param> = Omit<Widget.Spec<Param>, "render"> & {
  render?: Widget.Spec<Param>["render"];
};

// What every renderer's createWidgetType keeps: each type's draw (its
// component) and the root element its DecorationRoot draws. `render` is for
// the tests comparing a renderer with plain Wordgard.
export const widgetRegistry = <Draw>() => {
  const types = new WeakMap<Widget.Type<unknown>, { draw: Draw; element: string }>();
  const define = <Param>(
    { render = placeholder, ...spec }: SpecWithoutRender<Param>,
    draw: (type: Widget.Type<Param>) => Draw,
    element = "span"
  ): Widget.Type<Param> => {
    const type = defineWidgetType<Param>({ ...spec, render });
    types.set(type, { draw: draw(type), element });
    return type;
  };
  return {
    define,
    // For a renderer whose draw is the component itself (Vue's, Svelte's).
    create: <Param>({
      component,
      element,
      ...spec
    }: SpecWithoutRender<Param> & { component: Draw; element?: string }): Widget.Type<Param> =>
      define(spec, () => component, element),
    drawOf: (widget: Widget) => types.get(widget.type)?.draw ?? null,
    elementOf: (widget: Widget) => types.get(widget.type)?.element ?? "span",
  };
};

export const isComponentWidget = (widget: Widget) => drawn.has(widget.type);

// Wordgard adds attributes to a widget-drawn node by wrapping the widget in an
// element. Around a React widget, that element is marked: the view draws the
// widget alone, the attributes as props, so a selection (the class it adds)
// doesn't move the component under a new parent, which would remount it. The
// marked element still merges later attributes and takes wrappers, as
// Wordgard's.
const attributed = "widget";

export const attributeWidget = (widget: Widget, attrs: Attributes, tagName: string) =>
  Elt.create(
    tagName,
    isComponentWidget(widget) ? Attributes.merge(attrs, [reserved, attributed]) : attrs,
    [widget]
  );

// The React widget a marked element holds, its attributes being the widget's.
export const attributedWidget = (elt: Elt<unknown>) => {
  const [widget] = elt.children;
  return Attributes.get(elt.attrs, reserved) == attributed && widget instanceof Widget
    ? widget
    : null;
};

// The root elements React widgets forwarded their ref to, for the doc tile to
// check it got the widget's DOM.
export const widgetRoots = new WeakSet<Element>();

export const widgetRoot = (dom: Element | null) => {
  if (dom) widgetRoots.add(dom);
};
