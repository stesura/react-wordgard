// What a Vue shape, wrapper, mark or widget gives its component: its handlers, its root's tag and
// Wordgard's attributes, and its content or what it wraps. The one it has none of is null, so a
// component there doesn't take one from a decoration around it.
import { computed, getCurrentInstance, provide } from "vue";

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

const sameAttrs = (a: Record<string, string>, b: Record<string, string>) => {
  const keys = Object.keys(a);
  return keys.length == Object.keys(b).length && keys.every((key) => a[key] === b[key]);
};

export const provideDecoration = (
  decoration: DecorationContextValue,
  root: { tagName: () => string; attrs: () => Record<string, string> },
  {
    content = null,
    wrapped = null,
  }: { content?: ContentContextValue | null; wrapped?: WrappedContextValue | null } = {}
) => {
  provide(DecorationKey, decoration);
  const attrs = computed<Record<string, string>>((previous) => {
    const next = root.attrs();
    return previous && sameAttrs(previous, next) ? previous : next;
  });
  provide(DecorationRootKey, { tagName: root.tagName, attrs, owner: getCurrentInstance() });
  provide(ContentKey, content);
  provide(WrappedKey, wrapped);
};
