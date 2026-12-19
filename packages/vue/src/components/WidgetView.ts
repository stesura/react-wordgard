// Adapted from react-wordgard's WidgetView for Vue. While the widget is `eq` the one drawn, the
// component gets the same value, so it keeps its DOM, as Wordgard keeps an equal widget's.
import { computed, defineComponent, getCurrentInstance } from "vue";
import type { Widget } from "wordgard/editor";

import {
  VOID,
  attrsToRecord,
  checkPosRead,
  createDecorationHandlers,
  decorationRoot,
  rootReplaced,
  widgetRoot,
} from "@stesura/wordgard-view";
import { provideDecoration } from "../contexts/provideDecoration.js";
import { drawWidget, widgetElement } from "../decorations/VueWidgetType.js";
import { type DOMRef, forwardTo, mergeRefs, rootRef } from "../helpers/refs.js";

type Props = {
  widget: Widget;
  // The attributes of the node it draws.
  attrs?: readonly string[];
  // Whether it draws a selected node, or is in one's shape.
  selected?: boolean;
  // Also given the root: a Vue wrapper's, when this widget draws the node it
  // wraps.
  outerRef?: DOMRef;
};

export const WidgetView = defineComponent(
  (props: Props) => {
    const instance = getCurrentInstance();
    if (!instance) throw new Error("No component instance");
    let root: Element | null = null;
    const handlers = createDecorationHandlers(() => {
      checkPosRead(root);
      // A removed element keeps its last tile.
      const tile = root?.isConnected && root.wgTile;
      if (!tile) throw new Error("This Vue widget isn't drawn");
      return tile.posBefore;
    });
    let drawn = props.widget;
    // As react-wordgard's: a non-editable root other than a void element is
    // drawn uneditable, which Wordgard's setUneditable would otherwise set
    // after insertion.
    const attrs = () => {
      const record = attrsToRecord(props.attrs ?? []);
      const { type } = props.widget;
      if (
        !type.editable &&
        !VOID.test(widgetElement(props.widget)) &&
        !("contenteditable" in record)
      )
        record["contenteditable"] = "false";
      return record;
    };
    provideDecoration(
      { handlers, selected: computed(() => !!props.selected) },
      { tagName: () => widgetElement(drawn), attrs }
    );
    const ref = mergeRefs(
      (dom) => {
        // Kept through a detach, to tell a root the component replaced.
        if (!dom) return;
        if (root) rootReplaced(root, dom);
        root = dom;
      },
      widgetRoot,
      decorationRoot(handlers),
      forwardTo(() => props.outerRef)
    );
    const attach = rootRef(instance, ref);
    return () => {
      if (!drawn.eq(props.widget)) drawn = props.widget;
      const vnode = drawWidget(drawn);
      if (!vnode) throw new Error("Not a Vue widget");
      return attach(vnode, widgetElement(drawn));
    };
  },
  { props: ["widget", "attrs", "selected", "outerRef"] }
);
