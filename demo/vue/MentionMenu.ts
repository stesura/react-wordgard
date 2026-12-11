// Adapted from react-wordgard's demo (demo/MentionMenu.tsx) for Vue: suggestions for a mention.
// Typing `@` and a name lists the matching people; arrows move, Enter or a click inserts, Escape
// dismisses.
import { computed, defineComponent, ref } from "vue";

import { useEditorEventListener, useEditorState, useWordgard } from "@stesura/vue-wordgard";
import { insertMention, matchesOf, trigger, triggerAt } from "../mentions.js";
import { useFloatingAt } from "./useFloatingAt.js";

export const MentionMenu = defineComponent({
  setup() {
    const wg = useWordgard();
    const state = useEditorState();
    const found = computed(() => trigger(state.value));
    const dismissed = ref<string | null>(null);
    const index = ref(0);

    const at = computed(() => triggerAt(found.value));
    const matches = computed(() => matchesOf(found.value));
    const open = computed(
      () => found.value != null && found.value != dismissed.value && matches.value.length > 0
    );
    const selected = computed(() => Math.min(index.value, matches.value.length - 1));
    const coords = useFloatingAt(computed(() => (open.value ? at.value : null)));

    const insert = (id: string) => {
      if (at.value == null) return;
      insertMention(wg, at.value, id);
      index.value = 0;
    };

    useEditorEventListener("keydown", (_wg, event) => {
      if (!open.value) return false;
      const count = matches.value.length;
      if (event.key == "ArrowDown" || event.key == "ArrowUp") {
        const step = event.key == "ArrowDown" ? 1 : -1;
        index.value = (selected.value + step + count) % count;
      } else if (event.key == "Enter" || event.key == "Tab") {
        const [id] = matches.value[selected.value] ?? [];
        if (id) insert(id);
      } else if (event.key == "Escape") {
        dismissed.value = found.value;
      } else {
        return false;
      }
      return true;
    });

    return { open, coords, matches, selected, insert };
  },
  template: `
    <Teleport to="body">
      <ul
        v-if="open && coords"
        class="mention-menu"
        role="listbox"
        aria-label="People"
        :style="{ left: coords.left + 'px', top: coords.bottom + 'px' }"
        @mousedown.prevent
      >
        <li
          v-for="([id, { name, role }], i) in matches"
          :key="id"
          role="option"
          :aria-selected="i == selected"
          @click="insert(id)"
        >
          <strong>{{ name }}</strong> <span>{{ role }}</span>
        </li>
      </ul>
    </Teleport>`,
});
