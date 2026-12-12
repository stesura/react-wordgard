// Adapted from react-wordgard's DecorationContext.ts and DecorationRootContext.ts for Vue: the
// Vue decoration a component is drawn in, for the decoration composables, and its root's tag and
// Wordgard's attributes, for DecorationRoot. They reach the root from here, not by falling through:
// fallen through, they would win over the root's own, where react-wordgard's lose.
import {
  type ComponentInternalInstance,
  type ComputedRef,
  type InjectionKey,
  type Ref,
  inject,
} from "vue";

import type { DecorationHandlers } from "@stesura/wordgard-view";

export type DecorationContextValue = {
  readonly handlers: DecorationHandlers;
  readonly selected: Readonly<Ref<boolean>>;
};

// Null below what isn't a decoration (a node wrapper), so a component there
// doesn't take the one around it for its own.
export const DecorationKey: InjectionKey<DecorationContextValue | null> = Symbol("decoration");

export type DecorationRootValue = {
  readonly tagName: () => string;
  // The same record while its entries are: a root draws again only when they change.
  readonly attrs: ComputedRef<Record<string, string>>;
  // The view drawing the decoration's component, for a NodeContent to tell whether it's the root.
  readonly owner: ComponentInternalInstance | null;
};

export const DecorationRootKey: InjectionKey<DecorationRootValue | null> = Symbol("decorationRoot");

export const useDecorationContext = (composable: string) => {
  const context = inject(DecorationKey, null);
  if (!context)
    throw new Error(`${composable} is called outside a Vue shape, wrapper, mark or widget`);
  return context;
};
