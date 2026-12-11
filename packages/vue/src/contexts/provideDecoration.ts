// What a Vue shape, wrapper, mark or widget gives its component: its handlers, its root's tag, and
// its content or what it wraps. The one it has none of is null, so a component there doesn't take
// one from a decoration around it.
import { provide } from "vue";

import {
  type ContentContextValue,
  ContentKey,
  type WrappedContextValue,
  WrappedKey,
} from "./ContentContext.js";
import {
  type DecorationContextValue,
  DecorationKey,
  DecorationRootKey,
} from "./DecorationContext.js";

export const provideDecoration = (
  decoration: DecorationContextValue,
  tagName: () => string,
  {
    content = null,
    wrapped = null,
  }: { content?: ContentContextValue | null; wrapped?: WrappedContextValue | null } = {}
) => {
  provide(DecorationKey, decoration);
  provide(DecorationRootKey, { tagName });
  provide(ContentKey, content);
  provide(WrappedKey, wrapped);
};
