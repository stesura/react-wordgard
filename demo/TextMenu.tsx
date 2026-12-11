// The text menu (textFormatting.ts), drawn by React, shown once the mouse is up.
import React, { useState } from "react";
import { createPortal } from "react-dom";
import type { Mark } from "wordgard/doc";

import {
  useEditorEventCallback,
  useEditorEventListener,
  useEditorStateSelector,
} from "@stesura/react-wordgard";
import { buttons, hasLink, isActive, menuFrom, toggle, toggleLink } from "./textFormatting.js";
import { useFloatingAt } from "./useFloatingAt.js";

export const TextMenu = () => {
  const [focused, setFocused] = useState(false);
  const [pointerDown, setPointerDown] = useState(false);
  useEditorEventListener("focus", () => {
    setFocused(true);
    return false;
  });
  useEditorEventListener("blur", () => {
    setFocused(false);
    return false;
  });
  // Not while a mouse selection is being made: the mouseup may land outside
  // the editor.
  useEditorEventListener("mousedown", () => {
    setPointerDown(true);
    addEventListener("mouseup", () => setPointerDown(false), { once: true });
    return false;
  });

  const from = useEditorStateSelector(menuFrom);
  const open = focused && !pointerDown && from != null;
  // One character per button, so the selector's result compares by value.
  const active = useEditorStateSelector((state) =>
    open ? buttons.map(({ mark }) => (isActive(state, mark) ? "1" : "0")).join("") : ""
  );
  const linked = useEditorStateSelector((state) => open && hasLink(state));
  const coords = useFloatingAt(open ? from : null);

  const toggleMark = useEditorEventCallback((wg, mark: Mark) => toggle(wg, mark));
  const toggleLinked = useEditorEventCallback(toggleLink);

  if (!coords) return null;
  return createPortal(
    <div
      className="text-menu"
      role="toolbar"
      aria-label="Text formatting"
      style={{ left: coords.left, top: coords.top }}
      // Keeps the editor's focus and selection.
      onMouseDown={(event) => event.preventDefault()}
    >
      {buttons.map(({ label, title, mark }, i) => (
        <button
          key={title}
          type="button"
          title={title}
          aria-pressed={active[i] == "1"}
          onClick={() => toggleMark(mark)}
        >
          {label}
        </button>
      ))}
      <button type="button" title="Link" aria-pressed={linked} onClick={toggleLinked}>
        🔗
      </button>
    </div>,
    document.body
  );
};
