<!--
  Adapted from react-wordgard's demo (demo/InsertImage.tsx, by way of vue-wordgard's) for Svelte: the
  image form (imageForm.ts), drawn by Svelte.
-->
<script lang="ts">
  import { useEditorEffect, useEditorState, useWordgard } from "@stesura/svelte-wordgard";
  import { closeForm, description, formCoords, isFormOpen, submitForm } from "../imageForm.js";
  import { portal } from "./portal.js";

  const wg = useWordgard();
  const editorState = useEditorState();
  const open = $derived(isFormOpen(editorState.current));
  let coords = $state.raw<{ left: number; top: number } | null>(null);

  useEditorEffect(
    (wg) => {
      coords = formCoords(wg, open);
    },
    () => open
  );

  const close = () => closeForm(wg);

  const save = (event: SubmitEvent) => {
    event.preventDefault();
    submitForm(wg, event.currentTarget);
  };

  const escape = (event: KeyboardEvent) => {
    if (event.key == "Escape") close();
  };

  const focus = (element: HTMLElement) => element.focus();
</script>

{#if open && coords}
  <form
    {@attach portal}
    class="image-form"
    aria-label={description}
    style:left="{coords.left}px"
    style:top="{coords.top}px"
    onsubmit={save}
  >
    <label>
      Link
      <input
        {@attach focus}
        name="src"
        type="url"
        required
        placeholder="https://…"
        onkeydown={escape}
      />
    </label>
    <label>
      <span>Alt text <small>(optional)</small></span>
      <input name="alt" onkeydown={escape} />
    </label>
    <div>
      <button type="button" onclick={close}>Cancel</button>
      <button type="submit">Save</button>
    </div>
  </form>
{/if}
