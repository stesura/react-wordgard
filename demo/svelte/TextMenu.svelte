<!--
  Adapted from react-wordgard's demo (demo/TextMenu.tsx, by way of vue-wordgard's) for Svelte: a
  floating formatting toolbar over a text selection, after Stesura's text menu, simplified: marks
  only, shown once the mouse is up.
-->
<script lang="ts">
  import type { Mark } from "wordgard/doc";

  import { useEditorEventListener, useEditorState, useWordgard } from "@stesura/svelte-wordgard";
  import { buttons, hasLink, isActive, menuFrom, toggle, toggleLink } from "../textFormatting.js";
  import { portal } from "./portal.js";
  import { useFloatingAt } from "./useFloatingAt.svelte.js";

  const wg = useWordgard();
  const editorState = useEditorState();
  let focused = $state(false);
  let pointerDown = $state(false);
  useEditorEventListener("focus", () => {
    focused = true;
    return false;
  });
  useEditorEventListener("blur", () => {
    focused = false;
    return false;
  });
  // Not while a mouse selection is being made: the mouseup may land outside
  // the editor.
  useEditorEventListener("mousedown", () => {
    pointerDown = true;
    addEventListener("mouseup", () => (pointerDown = false), { once: true });
    return false;
  });

  const from = $derived(menuFrom(editorState.current));
  const open = $derived(focused && !pointerDown && from != null);
  const active = $derived(
    open ? buttons.map(({ mark }) => isActive(editorState.current, mark)) : []
  );
  const linked = $derived(open && hasLink(editorState.current));
  const coords = useFloatingAt(() => (open ? from : null));

  const toggleMark = (mark: Mark) => toggle(wg, mark);
  const toggleLinked = () => toggleLink(wg);
</script>

<!-- The mousedown's default kept would take the editor's focus and selection. -->
{#if open && coords.current}
  <div
    {@attach portal}
    class="text-menu"
    role="toolbar"
    tabindex="-1"
    aria-label="Text formatting"
    style:left="{coords.current.left}px"
    style:top="{coords.current.top}px"
    onmousedown={(event) => event.preventDefault()}
  >
    {#each buttons as { label, title, mark }, i (title)}
      <button type="button" {title} aria-pressed={!!active[i]} onclick={() => toggleMark(mark)}>
        {label}
      </button>
    {/each}
    <button type="button" title="Link" aria-pressed={linked} onclick={toggleLinked}>🔗</button>
  </div>
{/if}
