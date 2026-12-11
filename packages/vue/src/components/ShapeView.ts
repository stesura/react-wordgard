// Adapted from react-wordgard's ShapeView for Vue: draws a Vue shape's component, Wordgard's
// attributes falling through to its root. Its content goes to NodeContent, which re-renders alone
// when only the content changed. Its own commits are sorted out of Wordgard's DOM observer
// (`sortRecords`).
import { defineComponent, h, shallowRef } from "vue";
import type { Node } from "wordgard/doc";

import {
  type ChildView,
  type DecoElt,
  attrsToRecord,
  createShapeHandle,
  shapeAttributes,
} from "@stesura/wordgard-view";
import { shapeComponent } from "../decorations/VueShapeType.js";
import type { DOMRef } from "../helpers/refs.js";
import { setupNodeDecoration } from "./nodeDecoration.js";

type Props = {
  elt: DecoElt;
  node: Node;
  // The content's views, null for an atom.
  content: readonly ChildView[] | null;
  selected: boolean;
  // Also given the root: a Vue wrapper's, when this shape is what it wraps.
  outerRef?: DOMRef;
};

export const ShapeView = defineComponent(
  (props: Props) => {
    const { handle, ref, contentDOMRef } = createShapeHandle();
    const views = shallowRef(props.content);
    const { nodeProps, attach } = setupNodeDecoration(
      props,
      { handle, ref },
      { content: { views, ref: contentDOMRef } }
    );
    return () => {
      const { elt } = props;
      handle.atom = !elt.hasContent;
      views.value = props.content;
      const attrs = attrsToRecord(shapeAttributes(elt));
      const vnode = h(shapeComponent(elt), { ...attrs, nodeProps: nodeProps.value });
      return attach(vnode, elt.tagName);
    };
  },
  { props: ["elt", "node", "content", "selected", "outerRef"] }
);
