// Named after react-prosemirror's ReactNodeView, for Wordgard: draws a React shape's component. Its
// own commits are sorted out of Wordgard's DOM observer (`sortRecords`).
import { type ReactNode, useMemo, useState } from "react";
import type { Node } from "wordgard/doc";

import {
  type DecoElt,
  atomRef,
  createDecorationHandlers,
  createShapeHandle,
  decorationRoot,
  nodePos,
} from "@stesura/wordgard-view";
import { drawShape } from "../decorations/ReactShapeType.js";
import { useDecorationRoot } from "./useDecorationRoot.js";
import { mergeRefs } from "../helpers/refs.js";

type Props = {
  elt: DecoElt;
  node: Node;
  content: ReactNode;
  selected: boolean;
  // Also given the root: a React wrapper's, when this shape is what it wraps.
  outerRef?: ((dom: Element | null) => void) | undefined;
};

export const ShapeView = ({ elt, node, content, selected, outerRef }: Props) => {
  const [{ handle, ref, contentDOMRef }] = useState(createShapeHandle);
  const [handlers] = useState(() => createDecorationHandlers(nodePos(handle, "React")));
  const atom = !elt.hasContent;
  const rootRef = useMemo(
    () => mergeRefs(ref, outerRef, decorationRoot(handlers), atomRef(handle, atom)),
    [ref, outerRef, handlers, handle, atom]
  );
  const { attrs, provide } = useDecorationRoot(elt, rootRef, handlers, selected);
  return provide(
    drawShape(elt, {
      attrs,
      ref: rootRef,
      own: { nodeProps: { node, getPos: handlers.getPos, contentDOMRef }, children: content },
    })
  );
};
