// Named after react-prosemirror's ChildNodeViews, rewritten for Wordgard: draws what iterDeco lays
// out. Native widgets aren't React's: ReactDocTile puts their DOM in place after the commit. The
// node and mark views are given what draws their content: they don't import this module back.
import React, { memo } from "react";

import {
  type ChildView,
  cellOf,
  childViewKeys,
  isComponentWidget,
  shapeOf,
} from "@stesura/wordgard-view";
import { SeparatorHackView } from "./SeparatorHackView.js";
import { TextNodeView } from "./TextNodeView.js";
import { TrailingHackView } from "./TrailingHackView.js";
import { WidgetView } from "./WidgetView.js";
import { MarkView } from "./marks/MarkView.js";
import { DefaultNodeView } from "./nodes/DefaultNodeView.js";

type Props = {
  views: readonly ChildView[];
};

const renderChildViews = (views: readonly ChildView[]) =>
  childViewKeys(views).map(({ view, key }) => {
    switch (view.type) {
      case "node":
        return <DefaultNodeView key={key} cell={cellOf(view)} Content={ChildNodeViews} />;
      case "text":
        return <TextNodeView key={key} text={view.text} />;
      case "wrapper":
        return (
          <MarkView
            key={key}
            elt={view.elt}
            views={view.children}
            mark={view.mark}
            render={renderChildViews}
          />
        );
      case "buffer":
        return <SeparatorHackView key={key} />;
      case "composition":
        // React keeps what it last committed in its own node, so it never
        // writes to it; the browser's own node isn't React's to draw.
        return view.rendered === null ? null : <TextNodeView key={key} text={view.rendered} />;
      case "trailingHack":
        return <TrailingHackView key={key} />;
      case "widget":
        return isComponentWidget(view.widget) ? (
          <WidgetView key={key} widget={view.widget} />
        ) : null;
    }
  });

// Skipped when a plot's content keeps its shape (iterDeco's shapeOf): the
// nodes that changed in it get their views from their cells.
export const ChildNodeViews = memo(
  ({ views }: Props) => <>{renderChildViews(views)}</>,
  (a, b) => shapeOf(a.views) == shapeOf(b.views)
);
