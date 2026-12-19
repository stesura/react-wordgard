// Named after react-prosemirror's WidgetView, rewritten for Wordgard. Skipped while the widget is
// `eq`, so the component keeps its DOM, as Wordgard keeps an equal widget's.
import React, { memo, useMemo, useRef, useState } from "react";
import type { Widget } from "wordgard/editor";

import { DecorationContext } from "../contexts/DecorationContext.js";
import {
  VOID,
  checkPosRead,
  createDecorationHandlers,
  decorationRoot,
  rootReplaced,
  widgetRoot,
} from "@stesura/wordgard-view";
import { DecorationRootContext } from "../contexts/DecorationRootContext.js";
import { drawWidget, widgetElement } from "../decorations/ReactWidgetType.js";
import { componentProps, useAttrsRecord } from "../helpers/index.js";
import { mergeRefs } from "../helpers/refs.js";

type Props = {
  widget: Widget;
  // The attributes of the node it draws.
  attrs?: readonly string[];
  // Whether it draws a selected node, or is in one's shape.
  selected?: boolean;
  // Also given the root: a React wrapper's, when this widget draws the node
  // it wraps.
  outerRef?: ((dom: Element | null) => void) | undefined;
};

export const WidgetView = memo(
  ({ widget, attrs = none, selected = false, outerRef }: Props) => {
    const root = useRef<Element | null>(null);
    const [handlers] = useState(() =>
      createDecorationHandlers(() => {
        checkPosRead(root.current);
        // A removed element keeps its last tile.
        const tile = root.current?.isConnected && root.current.wgTile;
        if (!tile) throw new Error("This React widget isn't drawn");
        return tile.posBefore;
      })
    );
    const ref = useMemo(
      () =>
        mergeRefs(
          (dom) => {
            // Kept through React's `null`, to tell a root the component
            // replaced from its own state.
            if (!dom) return;
            if (root.current) rootReplaced(root.current, dom);
            root.current = dom;
          },
          widgetRoot,
          decorationRoot(handlers),
          outerRef
        ),
      [root, handlers, outerRef]
    );
    const decoration = useMemo(() => ({ handlers, selected }), [handlers, selected]);
    const tagName = widgetElement(widget);
    const own = useAttrsRecord(attrs);
    // A non-editable widget's root is drawn as Wordgard's setUneditable leaves it
    // (contenteditable="false", unless it's a void element), with React setting
    // the attribute before it inserts the element. Set later, it costs a style invalidation over the
    // document in Chromium when the page has `:has()` rules (Tailwind's
    // `group-has-*`): quadratic over a document's widgets.
    const uneditable = !widget.type.editable && !VOID.test(tagName);
    const record = useMemo(
      () =>
        uneditable && !("contenteditable" in own) ? { ...own, contenteditable: "false" } : own,
      [own, uneditable]
    );
    const decorationRootValue = useMemo(
      () => ({ tagName, attrs: record, ref }),
      [tagName, record, ref]
    );
    return (
      <DecorationContext.Provider value={decoration}>
        <DecorationRootContext.Provider value={decorationRootValue}>
          {drawWidget(widget, ref, componentProps(record))}
        </DecorationRootContext.Provider>
      </DecorationContext.Provider>
    );
  },
  (a, b) =>
    a.widget.eq(b.widget) &&
    a.outerRef == b.outerRef &&
    a.selected == b.selected &&
    sameAttrs(a.attrs ?? none, b.attrs ?? none)
);

const none: readonly string[] = [];

const sameAttrs = (a: readonly string[], b: readonly string[]) =>
  a.length == b.length && a.every((value, i) => value == b[i]);
