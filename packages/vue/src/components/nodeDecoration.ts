// What a Vue shape and a Vue wrapper set up alike: their handlers and contexts, their root's refs,
// and the `nodeProps` their component gets.
import { computed, getCurrentInstance } from "vue";
import type { Node } from "wordgard/doc";

import {
  type DecoElt,
  attrsToRecord,
  createDecorationHandlers,
  decorationRoot,
  nodePos,
  shapeAttributes,
} from "@stesura/wordgard-view";
import type { ContentContextValue, WrappedContextValue } from "../contexts/ContentContext.js";
import { provideDecoration } from "../contexts/provideDecoration.js";
import { type DOMRef, forwardTo, mergeRefs, rootRef } from "../helpers/refs.js";
import { vueWords } from "../words.js";

type NodeDecorationProps = {
  elt: DecoElt;
  node: Node;
  selected: boolean;
  outerRef?: DOMRef;
};

export const setupNodeDecoration = (
  props: NodeDecorationProps,
  { handle, ref }: { handle: { readonly root: Element | null }; ref: DOMRef },
  given: { content?: ContentContextValue; wrapped?: WrappedContextValue }
) => {
  const instance = getCurrentInstance();
  if (!instance) throw new Error("No component instance");
  const handlers = createDecorationHandlers(nodePos(handle, vueWords.name));
  provideDecoration(
    { handlers, selected: computed(() => props.selected) },
    { tagName: () => props.elt.tagName, attrs: () => attrsToRecord(shapeAttributes(props.elt)) },
    given
  );
  const root = mergeRefs(
    ref,
    decorationRoot(handlers),
    forwardTo(() => props.outerRef)
  );
  // The same object while the node is: the component renders again only
  // when its node changed (DecorationRoot alone, when its attributes did).
  const nodeProps = computed(() => ({ node: props.node, getPos: handlers.getPos }));
  return { nodeProps, attach: rootRef(instance, root) };
};
