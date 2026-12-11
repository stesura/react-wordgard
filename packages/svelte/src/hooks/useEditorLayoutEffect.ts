// Adapted from react-wordgard's useEditorLayoutEffect (by way of vue-wordgard's) for Svelte. The
// script runs once, so `read` and `write` read the component's state as it is when they run.
import { onDestroy } from "svelte";

import { type EditorLayoutEffect, addLayoutEffect } from "@stesura/wordgard-view";
import { useEditorContext } from "../contexts/EditorContext.js";

export type { EditorLayoutEffect };

/**
 * Runs inside every editor update, without rendering: `read` in Wordgard's read phase, then `write`
 * with its value in the write phase, on the same paint as the document. For what moves with the
 * text (markers in the margin, pagination). It can't dispatch: Wordgard throws during its update. A
 * `read` returning `undefined` skips its write, and when no read asks for a write, none is
 * scheduled, which spares Wordgard measuring again. Reads run in the order the effects were
 * registered.
 */
export const useEditorLayoutEffect = <T>(effect: EditorLayoutEffect<T>) => {
  onDestroy(addLayoutEffect(useEditorContext("useEditorLayoutEffect"), () => effect));
};
