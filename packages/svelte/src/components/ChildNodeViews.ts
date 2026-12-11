// Adapted from react-wordgard's ChildNodeViews (by way of vue-wordgard's) for Svelte: what iterDeco
// lays out, drawn into an element as keyed parts (parts.ts). Native widgets draw nothing: the doc
// tile puts their DOM in place after the commit.
import { Elt } from "wordgard/doc";

import { type ChildView, cellOf, childViewKeys, isComponentWidget } from "@stesura/wordgard-view";
import { SeparatorHackView } from "./SeparatorHackView.js";
import { TextNodeView } from "./TextNodeView.js";
import { TrailingHackView } from "./TrailingHackView.js";
import { WidgetView } from "./WidgetView.js";
import { MarkView } from "./marks/MarkView.js";
import { DefaultNodeView } from "./nodes/DefaultNodeView.js";
import type { DrawContext, Part } from "./parts.js";

const byKey = (parts: readonly Part[]) => new Map(parts.map((part) => [part.key, part]));

// The parts of `views`, reusing those of `last` with the same keys.
export const drawChildViews = (
  views: readonly ChildView[],
  last: readonly Part[],
  context: DrawContext
): Part[] => {
  const old = last.length ? byKey(last) : null;
  return childViewKeys(views).flatMap(({ view, key }): Part[] => {
    const before = old?.get(key);
    switch (view.type) {
      case "node":
        return view.shape instanceof Elt || isComponentWidget(view.shape)
          ? [DefaultNodeView(before, key, cellOf(view), context)]
          : [];
      case "text":
        return [TextNodeView(before, key, view.text, context)];
      case "wrapper":
        return [MarkView(before, key, view, context)];
      case "buffer":
        return [SeparatorHackView(before, key, context)];
      case "composition":
        // What we last drew there, which we then never write to; the browser's
        // own node isn't ours to draw.
        return view.rendered === null ? [] : [TextNodeView(before, key, view.rendered, context)];
      case "trailingHack":
        return [TrailingHackView(before, key, context)];
      case "widget":
        return isComponentWidget(view.widget)
          ? [WidgetView(before, key, { widget: view.widget, attrs: [], selected: false }, context)]
          : [];
    }
  });
};
