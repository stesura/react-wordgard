// The image form (imageForm.ts), drawn by React.
import React, { type FormEvent, useState } from "react";
import { createPortal } from "react-dom";

import {
  useEditorEffect,
  useEditorEventCallback,
  useEditorStateSelector,
} from "@stesura/react-wordgard";
import { closeForm, description, formCoords, isFormOpen, submitForm } from "./imageForm.js";

export const InsertImage = () => {
  const open = useEditorStateSelector(isFormOpen);
  const [coords, setCoords] = useState<{ left: number; top: number } | null>(null);
  useEditorEffect((wg) => setCoords(formCoords(wg, open)), [open]);
  const close = useEditorEventCallback(closeForm);
  const submit = useEditorEventCallback(submitForm);
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    submit(event.currentTarget);
  };

  if (!open || !coords) return null;
  return createPortal(
    <form
      className="image-form"
      aria-label={description}
      style={coords}
      onSubmit={save}
      onKeyDown={(event) => event.key == "Escape" && close()}
    >
      <label>
        Link
        <input name="src" type="url" required autoFocus placeholder="https://…" />
      </label>
      <label>
        <span>
          Alt text <small>(optional)</small>
        </span>
        <input name="alt" />
      </label>
      <div>
        <button type="button" onClick={close}>
          Cancel
        </button>
        <button type="submit">Save</button>
      </div>
    </form>,
    document.body
  );
};
