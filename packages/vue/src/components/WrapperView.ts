// Adapted from react-wordgard's WrapperView for Vue: draws a Vue wrapper's component, what it wraps
// going to its WrappedNode. No effects: VueDocTile builds the tiles over what it commits.
import { type VNode, defineComponent, h, shallowRef } from "vue";
import type { Node } from "wordgard/doc";

import { type DecoElt, createWrapperHandle } from "@stesura/wordgard-view";
import { wrapperComponent } from "../decorations/VueWrapperType.js";
import type { DOMRef } from "../helpers/refs.js";
import { setupNodeDecoration } from "./nodeDecoration.js";

type Props = {
  elt: DecoElt;
  node: Node;
  // Draws what's wrapped, its root's ref given.
  wrapped: (ref: DOMRef) => VNode;
  selected: boolean;
  outerRef?: DOMRef;
};

export const WrapperView = defineComponent(
  (props: Props) => {
    const { handle, ref, wrappedRef } = createWrapperHandle();
    const draw = shallowRef(() => props.wrapped(wrappedRef));
    const { nodeProps, attach } = setupNodeDecoration(
      props,
      { handle, ref },
      { wrapped: { draw } }
    );
    return () => {
      const { elt, wrapped } = props;
      draw.value = () => wrapped(wrappedRef);
      const vnode = h(wrapperComponent(elt), { nodeProps: nodeProps.value });
      return attach(vnode, elt.tagName);
    };
  },
  { props: ["elt", "node", "wrapped", "selected", "outerRef"] }
);
