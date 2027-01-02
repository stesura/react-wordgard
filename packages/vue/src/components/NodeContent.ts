// Not in react-wordgard, where the content is `children`, put in the `contentDOMRef` element. A
// slot would put anchors (empty text nodes) in the content element, beside the text, so the
// content element is this component (or a DecorationRoot with `content`), the content its own
// children. The `before` and `after` slots are chrome beside a container's content (blocks, not
// text), without anchors.
import {
  type ComponentInternalInstance,
  type Slots,
  type VNode,
  defineComponent,
  getCurrentInstance,
  h,
  inject,
} from "vue";

import { localTagName } from "@stesura/wordgard-view";
import { type ContentContextValue, ContentKey } from "../contexts/ContentContext.js";
import { DecorationRootKey } from "../contexts/DecorationContext.js";
import { withoutAnchors } from "../helpers/props.js";
import { withRef } from "../helpers/refs.js";
import { updateInFlush } from "../sync.js";
import { renderChildViews } from "./ChildNodeViews.js";

// The content context, for a component drawing the content element.
const useContent = (component: string) => {
  const content = inject(ContentKey, null);
  if (!content)
    throw new Error(
      `${component} is the content of a Vue shape or mark: use it in their component`
    );
  updateInFlush();
  return content;
};

// Whether `instance` is the root the decoration's component draws: each component between them has
// it, through their roots, as its own root. Read in setup, when each one's `subTree` is the root it
// is mounting.
const rootOf = (instance: ComponentInternalInstance, owner: ComponentInternalInstance | null) => {
  let at = instance;
  while (at.parent && at.parent != owner) {
    if (at.parent.subTree != at.vnode) return false;
    at = at.parent;
  }
  return at.parent == owner;
};

// The content element's children: the slots' keys are scoped by slot, as the compiler numbers each
// one's `v-if`s from 0.
export const contentChildren = (content: ContentContextValue, slots: Slots): VNode[] => [
  ...withoutAnchors(slots.before?.() ?? [], "before."),
  ...renderChildViews(content.views.value ?? []),
  ...withoutAnchors(slots.after?.() ?? [], "after."),
];

/**
 * The content element of a Vue shape or mark, `as` (by default the decoration's own element), its
 * children the node's content. As the component's root, it is both root and content element.
 */
export const NodeContent = defineComponent(
  (props: { as?: string }, { slots }) => {
    const content = useContent("NodeContent");
    const root = inject(DecorationRootKey, null);
    // The root, it takes Wordgard's attributes; inside a root drawn by hand, none.
    const instance = getCurrentInstance();
    const isRoot = !!root && !!instance && rootOf(instance, root.owner);
    return () => {
      const tag = props.as ?? (root ? localTagName(root.tagName()) : "div");
      const vnode = h(tag, isRoot ? root.attrs.value : null, contentChildren(content, slots));
      return withRef(vnode, content.ref);
    };
  },
  { props: ["as"] }
);
