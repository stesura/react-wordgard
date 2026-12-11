// Adapted from react-wordgard's demo (demo/TextMenu.tsx) for Vue: a floating formatting toolbar
// over a text selection, after Stesura's text menu, simplified: marks only, shown once the mouse
// is up.
import { computed, defineComponent, ref } from "vue";
import type { Mark } from "wordgard/doc";

import { useEditorEventListener, useEditorState, useWordgard } from "@stesura/vue-wordgard";
import { buttons, hasLink, isActive, menuFrom, toggle, toggleLink } from "../textFormatting.js";
import { useFloatingAt } from "./useFloatingAt.js";

export const TextMenu = defineComponent({
  setup() {
    const wg = useWordgard();
    const state = useEditorState();
    const focused = ref(false);
    const pointerDown = ref(false);
    useEditorEventListener("focus", () => {
      focused.value = true;
      return false;
    });
    useEditorEventListener("blur", () => {
      focused.value = false;
      return false;
    });
    // Not while a mouse selection is being made: the mouseup may land outside
    // the editor.
    useEditorEventListener("mousedown", () => {
      pointerDown.value = true;
      addEventListener("mouseup", () => (pointerDown.value = false), { once: true });
      return false;
    });

    const from = computed(() => menuFrom(state.value));
    const open = computed(() => focused.value && !pointerDown.value && from.value != null);
    const active = computed(() =>
      open.value ? buttons.map(({ mark }) => isActive(state.value, mark)) : []
    );
    const linked = computed(() => open.value && hasLink(state.value));
    const coords = useFloatingAt(computed(() => (open.value ? from.value : null)));

    return {
      buttons,
      open,
      active,
      linked,
      coords,
      toggle: (mark: Mark) => toggle(wg, mark),
      toggleLink: () => toggleLink(wg),
    };
  },
  // The mousedown's default kept would take the editor's focus and selection.
  template: `
    <Teleport to="body">
      <div
        v-if="open && coords"
        class="text-menu"
        role="toolbar"
        aria-label="Text formatting"
        :style="{ left: coords.left + 'px', top: coords.top + 'px' }"
        @mousedown.prevent
      >
        <button
          v-for="({ label, title, mark }, i) in buttons"
          :key="title"
          type="button"
          :title="title"
          :aria-pressed="!!active[i]"
          @click="toggle(mark)"
        >
          {{ label }}
        </button>
        <button type="button" title="Link" :aria-pressed="linked" @click="toggleLink">🔗</button>
      </div>
    </Teleport>`,
});
