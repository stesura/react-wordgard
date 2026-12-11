<!--
  Adapted from react-wordgard's demo (demo/MentionMenu.tsx, by way of vue-wordgard's) for Svelte:
  suggestions for a mention. Typing `@` and a name lists the matching people; arrows move, Enter or
  a click inserts, Escape dismisses.
-->
<script lang="ts">
  import { useEditorEventListener, useEditorState, useWordgard } from "@stesura/svelte-wordgard";
  import { insertMention, matchesOf, trigger, triggerAt } from "../mentions.js";
  import { portal } from "./portal.js";
  import { useFloatingAt } from "./useFloatingAt.svelte.js";

  const wg = useWordgard();
  const editorState = useEditorState();
  const found = $derived(trigger(editorState.current));
  let dismissed = $state<string | null>(null);
  let index = $state(0);

  const at = $derived(triggerAt(found));
  const matches = $derived(matchesOf(found));
  const open = $derived(found != null && found != dismissed && matches.length > 0);
  const selected = $derived(Math.min(index, matches.length - 1));
  const coords = useFloatingAt(() => (open ? at : null));

  const insert = (id: string) => {
    if (at == null) return;
    insertMention(wg, at, id);
    index = 0;
  };

  useEditorEventListener("keydown", (_wg, event) => {
    if (!open) return false;
    const count = matches.length;
    if (event.key == "ArrowDown" || event.key == "ArrowUp") {
      const step = event.key == "ArrowDown" ? 1 : -1;
      index = (selected + step + count) % count;
    } else if (event.key == "Enter" || event.key == "Tab") {
      const [id] = matches[selected] ?? [];
      if (id) insert(id);
    } else if (event.key == "Escape") {
      dismissed = found;
    } else {
      return false;
    }
    return true;
  });
</script>

<!-- The mousedown's default kept would take the editor's focus and selection. -->
{#if open && coords.current}
  <ul
    {@attach portal}
    class="mention-menu"
    role="listbox"
    aria-label="People"
    style:left="{coords.current.left}px"
    style:top="{coords.current.bottom}px"
    onmousedown={(event) => event.preventDefault()}
  >
    {#each matches as [id, { name, role }], i (id)}
      <!-- Its keys are the editor's (the keydown listener above). -->
      <!-- svelte-ignore a11y_click_events_have_key_events -->
      <li role="option" aria-selected={i == selected} onclick={() => insert(id)}>
        <strong>{name}</strong> <span>{role}</span>
      </li>
    {/each}
  </ul>
{/if}
