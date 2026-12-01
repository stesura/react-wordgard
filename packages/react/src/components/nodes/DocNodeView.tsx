// Named after react-prosemirror's DocNodeView, rewritten for Wordgard: renders straight into
// Wordgard's content element, React's container.

import React from "react";

import type { ChildView } from "@stesura/wordgard-view";
import { ChildNodeViews } from "../ChildNodeViews.js";
import { NodeRootPropsBoundary } from "../NodeRootProps.js";

type Props = {
  views: readonly ChildView[];
};

// A boundary: an editor drawn inside a node's chrome takes none of that node's wrapper props.
export const DocNodeView = ({ views }: Props) => (
  <NodeRootPropsBoundary>
    <ChildNodeViews views={views} />
  </NodeRootPropsBoundary>
);
