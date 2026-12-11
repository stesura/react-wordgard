// Adapted from react-wordgard's useEditorLayoutEffect for Vue. Setup runs once, so `read` and
// `write` read the component's state as it is when they run: no latest-value ref. Registered before
// mounting, in the patch: a document WordgardDoc mounts runs its `onMounted` a tick later.
import { type EditorLayoutEffect, addLayoutEffect } from "@stesura/wordgard-view";
import { followEditor, useEditorSource } from "../contexts/EditorContext.js";

export type { EditorLayoutEffect };

/**
 * Runs inside every editor update, without rendering: `read` in Wordgard's read phase, then `write`
 * with its value in the write phase, on the same paint as the document. For what moves with the
 * text (markers in the margin, pagination). It can't dispatch: Wordgard throws during its update. A
 * `read` returning `undefined` skips its write, and when no read asks for a write, none is
 * scheduled, which spares Wordgard measuring again. Reads run in the order the effects were
 * registered. Under a `WordgardScope`, it moves to the editor the scope gives.
 */
export const useEditorLayoutEffect = <T>(effect: EditorLayoutEffect<T>) =>
  followEditor(
    useEditorSource("useEditorLayoutEffect"),
    (editor) => addLayoutEffect(editor, () => effect),
    true
  );
