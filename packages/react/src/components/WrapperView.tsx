// Like ShapeView, no effects: ReactDocTile builds the tiles over what it commits.
import { type ReactNode, useMemo, useState } from "react";
import type { Node } from "wordgard/doc";

import {
  type DecoElt,
  createDecorationHandlers,
  createWrapperHandle,
  decorationRoot,
  nodePos,
} from "@stesura/wordgard-view";
import { drawWrapper } from "../decorations/ReactWrapperType.js";
import { useDecorationRoot } from "./useDecorationRoot.js";
import { mergeRefs } from "../helpers/refs.js";

type Props = {
  elt: DecoElt;
  node: Node;
  // Draws what's wrapped, its root's ref given.
  wrapped: (ref: (dom: Element | null) => void) => ReactNode;
  selected: boolean;
  outerRef?: ((dom: Element | null) => void) | undefined;
};

export const WrapperView = ({ elt, node, wrapped, selected, outerRef }: Props) => {
  const [{ handle, ref, wrappedRef }] = useState(createWrapperHandle);
  const [handlers] = useState(() => createDecorationHandlers(nodePos(handle, "React")));
  const rootRef = useMemo(
    () => mergeRefs(ref, outerRef, decorationRoot(handlers)),
    [ref, outerRef, handlers]
  );
  const { attrs, provide } = useDecorationRoot(elt, rootRef, handlers, selected);
  return provide(
    drawWrapper(elt, {
      attrs,
      ref: rootRef,
      own: { nodeProps: { node, getPos: handlers.getPos }, children: wrapped(wrappedRef) },
    })
  );
};
