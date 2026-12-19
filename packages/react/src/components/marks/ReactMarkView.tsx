// Named after react-prosemirror's ReactMarkView, rewritten for Wordgard. Like ShapeView, no
// effects: ReactDocTile builds the tiles over what it commits.
import { type ReactNode, useMemo, useState } from "react";
import type { Mark } from "wordgard/doc";

import {
  type DecoElt,
  checkPosRead,
  createDecorationHandlers,
  createShapeHandle,
  decorationRoot,
} from "@stesura/wordgard-view";
import { drawMark } from "../../decorations/ReactMarkType.js";
import { useDecorationRoot } from "../useDecorationRoot.js";
import { mergeRefs } from "../../helpers/refs.js";

type Props = {
  elt: DecoElt;
  mark: Mark;
  children: ReactNode;
};

export const ReactMarkView = ({ elt, mark, children }: Props) => {
  const [{ handle, ref, contentDOMRef }] = useState(createShapeHandle);
  const [handlers] = useState(() =>
    createDecorationHandlers(() => {
      checkPosRead(handle.root);
      const tile = handle.root?.isConnected ? handle.root.wgTile : undefined;
      if (!tile) throw new Error("This React mark isn't drawn");
      return tile.posBefore;
    })
  );
  const rootRef = useMemo(() => mergeRefs(ref, decorationRoot(handlers)), [ref, handlers]);
  // A mark is no node: never selected.
  const { attrs, provide } = useDecorationRoot(elt, rootRef, handlers, false);
  return provide(
    drawMark(elt, {
      attrs,
      ref: rootRef,
      own: { markProps: { mark, getPos: handlers.getPos, contentDOMRef }, children },
    })
  );
};
