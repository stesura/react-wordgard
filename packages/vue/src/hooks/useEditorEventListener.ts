// Adapted from react-wordgard's useEditorEventListener for Vue: RenderedWordgard installs a
// `prec.highest` Wordgard.domEventHandler per type. The latest registered runs first.
import type { Wordgard } from "wordgard/editor";

import { type EditorEvent, addEditorListener } from "@stesura/wordgard-view";
import { followEditor, useEditorSource } from "../contexts/EditorContext.js";

/**
 * Listens to the editor's DOM events of `type`, before Wordgard's handlers and keymaps, while the
 * component is mounted. Returning `true` handles the event: Wordgard calls `preventDefault` and
 * skips its own handling. Key events during a composition don't come; handling `input`,
 * `beforeinput` or a composition event skips Wordgard's own handling of it, so leave typing to
 * Wordgard. Under a `WordgardScope`, it moves to the editor the scope gives.
 */
export const useEditorEventListener = <Type extends EditorEvent>(
  type: Type,
  handler: (wg: Wordgard, event: HTMLElementEventMap[Type]) => boolean | void
) =>
  followEditor(
    useEditorSource("useEditorEventListener"),
    ({ wg }) => addEditorListener(wg, type, (event) => handler(wg, event)),
    true
  );
