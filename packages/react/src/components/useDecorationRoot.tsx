// The contexts a React shape, wrapper or mark draws its component in: its
// decoration's handlers, and its root for DecorationRoot.
import React, { type ReactNode, useMemo } from "react";

import { DecorationContext } from "../contexts/DecorationContext.js";
import { DecorationRootContext } from "../contexts/DecorationRootContext.js";
import { type DecoElt, type DecorationHandlers, shapeAttributes } from "@stesura/wordgard-view";
import { componentProps, useAttrsRecord } from "../helpers/index.js";

export const useDecorationRoot = (
  elt: DecoElt,
  rootRef: (dom: Element | null) => void,
  handlers: DecorationHandlers,
  selected: boolean
) => {
  const decoration = useMemo(() => ({ handlers, selected }), [handlers, selected]);
  const attrs = useAttrsRecord(shapeAttributes(elt));
  const root = useMemo(
    () => ({ tagName: elt.tagName, attrs, ref: rootRef }),
    [elt.tagName, attrs, rootRef]
  );
  return {
    attrs: componentProps(attrs),
    provide: (children: ReactNode) => (
      <DecorationContext.Provider value={decoration}>
        <DecorationRootContext.Provider value={root}>{children}</DecorationRootContext.Provider>
      </DecorationContext.Provider>
    ),
  };
};
