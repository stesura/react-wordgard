// Adapted from react-wordgard's MarkView for Vue: an element-shaped mark, the span of a text run's
// attribute-shaped marks, or a Vue mark, with its content as its own children.
import { type VNode, h } from "vue";

import { type ChildView, attrsToRecord, localTagName, viewRoot } from "@stesura/wordgard-view";
import { withRef } from "../../helpers/refs.js";
import { VueMarkView } from "./VueMarkView.js";

type WrapperView = Extract<ChildView, { type: "wrapper" }>;

// `content` is ChildNodeViews's renderChildViews.
export const MarkView = (
  key: string,
  { elt, mark, children }: WrapperView,
  content: (views: readonly ChildView[]) => VNode[]
) =>
  mark
    ? h(VueMarkView, { key, elt, mark, views: children })
    : withRef(
        h(localTagName(elt.tagName), { key, ...attrsToRecord(elt.attrs, "^") }, content(children)),
        viewRoot
      );
