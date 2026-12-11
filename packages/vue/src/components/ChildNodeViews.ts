// Adapted from react-wordgard's ChildNodeViews for Vue: what iterDeco lays out, as an element's own
// children. Functions returning vnodes, not a component: a component with several roots puts
// anchors (empty text nodes) around them, so `drawList` stands for React's memo. Native widgets
// draw nothing: the doc tile puts their DOM in place after the commit. The node and mark views are
// given `renderChildViews` for their content: they don't import this module back.
import { type VNode, h } from "vue";
import { Elt } from "wordgard/doc";

import { type ChildView, cellOf, childViewKeys, isComponentWidget } from "@stesura/wordgard-view";
import { SeparatorHackView } from "./SeparatorHackView.js";
import { TextNodeView } from "./TextNodeView.js";
import { TrailingHackView } from "./TrailingHackView.js";
import { WidgetView } from "./WidgetView.js";
import { MarkView } from "./marks/MarkView.js";
import { DefaultNodeView } from "./nodes/DefaultNodeView.js";

export const renderChildViews = (views: readonly ChildView[]): VNode[] =>
  childViewKeys(views).flatMap(({ view, key }) => {
    switch (view.type) {
      case "node":
        return view.shape instanceof Elt || isComponentWidget(view.shape)
          ? [h(DefaultNodeView, { key, cell: cellOf(view), content: renderChildViews })]
          : [];
      case "text":
        return [TextNodeView(key, view.text)];
      case "wrapper":
        return [MarkView(key, view, renderChildViews)];
      case "buffer":
        return [SeparatorHackView(key)];
      case "composition":
        // Vue keeps what it last committed in its own node, so it never
        // writes to it; the browser's own node isn't Vue's to draw.
        return view.rendered === null ? [] : [TextNodeView(key, view.rendered)];
      case "trailingHack":
        return [TrailingHackView(key)];
      case "widget":
        return isComponentWidget(view.widget) ? [h(WidgetView, { key, widget: view.widget })] : [];
    }
  });
