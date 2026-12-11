// The mention suggestions (mentions.ts), drawn by React.
import React, { useState } from "react";
import { createPortal } from "react-dom";

import {
  useEditorEventCallback,
  useEditorEventListener,
  useEditorStateSelector,
} from "@stesura/react-wordgard";
import { insertMention, matchesOf, trigger, triggerAt } from "./mentions.js";
import { useFloatingAt } from "./useFloatingAt.js";

export const MentionMenu = () => {
  const found = useEditorStateSelector(trigger);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [index, setIndex] = useState(0);

  const at = triggerAt(found);
  const matches = matchesOf(found);
  const open = found != null && found != dismissed && matches.length > 0;
  const selected = Math.min(index, matches.length - 1);
  const coords = useFloatingAt(open ? at : null);

  const insert = useEditorEventCallback((wg, id: string) => {
    if (at == null) return;
    insertMention(wg, at, id);
    setIndex(0);
  });

  useEditorEventListener("keydown", (_wg, event) => {
    if (!open) return false;
    if (event.key == "ArrowDown" || event.key == "ArrowUp") {
      const step = event.key == "ArrowDown" ? 1 : -1;
      setIndex((selected + step + matches.length) % matches.length);
    } else if (event.key == "Enter" || event.key == "Tab") {
      const [id] = matches[selected] ?? [];
      if (id) insert(id);
    } else if (event.key == "Escape") {
      setDismissed(found);
    } else {
      return false;
    }
    return true;
  });

  if (!open || !coords) return null;
  return createPortal(
    <ul
      className="mention-menu"
      role="listbox"
      aria-label="People"
      style={{ left: coords.left, top: coords.bottom }}
      onMouseDown={(event) => event.preventDefault()}
    >
      {matches.map(([id, { name, role }], i) => (
        <li key={id} role="option" aria-selected={i == selected} onClick={() => insert(id)}>
          <strong>{name}</strong> <span>{role}</span>
        </li>
      ))}
    </ul>,
    document.body
  );
};
