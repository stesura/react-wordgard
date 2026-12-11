// Vue vnode helpers.
import { Comment, Fragment, Text, type VNode, cloneVNode, isVNode } from "vue";

// A slot's vnodes as an element's own children, without what would leave
// anchors in it: a fragment's (a `v-for`, a `<template v-if>`) are flattened,
// a `v-if`'s comment and empty text dropped. A fragment's children are keyed
// within it, as `v-if` keys its branches 0, 1…: theirs are scoped by the
// fragment's place, which `v-if`'s comment keeps when the branch is gone.
export const withoutAnchors = (vnodes: readonly VNode[], scope = ""): VNode[] =>
  vnodes.flatMap((vnode, i) => {
    if (vnode.type == Comment) return [];
    if (vnode.type == Text && !vnode.children) return [];
    if (vnode.type == Fragment && Array.isArray(vnode.children))
      return withoutAnchors(vnode.children.filter(isVNode), `${scope}${String(vnode.key ?? i)}.`);
    if (!scope) return [vnode];
    return [cloneVNode(vnode, { key: `${scope}${String(vnode.key ?? `#${i}`)}` })];
  });
