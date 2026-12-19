// While a renderer commits inside Wordgard's flush, the tiles are the previous
// build's: a position read then is stale, or throws where the component has no
// root yet. Selectors, `computed`s and immediate watchers run there. Kept per
// editor's content element: a sub-editor flushing during its host's commit
// reads its own build.
const committing = new Map<Element, number>();

/** Runs `commit` for the editor drawn in `dom`, the span where its positions are the previous build's. */
export const whileCommitting = <T>(dom: Element, commit: () => T): T => {
  committing.set(dom, (committing.get(dom) ?? 0) + 1);
  try {
    return commit();
  } finally {
    const left = (committing.get(dom) ?? 1) - 1;
    if (left) committing.set(dom, left);
    else committing.delete(dom);
  }
};

/**
 * The content element of the editor `node` is in: an editor nested in a
 * shape's chrome (a sub-editor) has its own.
 */
export const editorAround = (node: Node | null) => {
  for (let cur = node; cur; cur = cur.parentNode) if (cur.wgTile?.isDoc) return cur;
  return null;
};

// Bundlers replace `process.env.NODE_ENV`; without one, no checks.
const development = (() => {
  try {
    return process.env.NODE_ENV !== "production";
  } catch {
    return false;
  }
})();

/**
 * In development, throws when a decoration's `getPos()` runs while the
 * renderer commits its editor (`root`, the decoration's root): every misuse
 * fails at its first render, not only on the rare one where the node has no
 * root yet.
 */
export const checkPosRead = (root: Element | null): void => {
  if (!development || !committing.size) return;
  // No root yet (a decoration drawn in this commit): its editor is the one committing.
  const editor = root && editorAround(root);
  if (!root || (editor instanceof Element && committing.has(editor)))
    throw new Error(
      "getPos() called during render: use it in a handler, useEditorEffect or useEditorLayoutEffect"
    );
};
