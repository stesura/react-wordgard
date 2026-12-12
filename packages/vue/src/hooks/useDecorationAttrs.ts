// Not in react-wordgard, whose components get Wordgard's attributes as props: a Vue component
// gets them here, for a root it draws by hand (DecorationRoot applies them itself).
import { type ComputedRef, inject } from "vue";

import { DecorationRootKey } from "../contexts/DecorationContext.js";
import { updateInFlush } from "../sync.js";

/**
 * Wordgard's attributes for the root of a Vue shape, wrapper, mark or widget the component draws
 * by hand: the node's, the selection's class, the decorations'. Call it in setup and bind them on
 * the root, before the component's own to let those win (`const attrs = useDecorationAttrs()`,
 * then `<img v-bind="attrs" class="picture" />`). Without it, a root drawn by hand gets none.
 */
export const useDecorationAttrs = (): ComputedRef<Record<string, string>> => {
  const root = inject(DecorationRootKey, null);
  if (!root)
    throw new Error("useDecorationAttrs is called outside a Vue shape, wrapper, mark or widget");
  updateInFlush();
  return root.attrs;
};
