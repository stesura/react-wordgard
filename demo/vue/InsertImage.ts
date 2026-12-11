// Adapted from react-wordgard's demo (demo/InsertImage.tsx) for Vue: the image form
// (imageForm.ts), drawn by Vue.
import { computed, defineComponent, shallowRef } from "vue";

import { useEditorEffect, useEditorState, useWordgard } from "@stesura/vue-wordgard";
import { closeForm, description, formCoords, isFormOpen, submitForm } from "../imageForm.js";
import { focus } from "./focus.js";

export const InsertImage = defineComponent({
  directives: { focus },
  setup() {
    const wg = useWordgard();
    const state = useEditorState();
    const open = computed(() => isFormOpen(state.value));
    const coords = shallowRef<{ left: number; top: number } | null>(null);
    useEditorEffect((wg) => {
      coords.value = formCoords(wg, open.value);
    }, open);
    const close = () => closeForm(wg);
    const save = (event: SubmitEvent) => submitForm(wg, event.currentTarget);

    return { open, coords, description, close, save };
  },
  template: `
    <Teleport to="body">
      <form
        v-if="open && coords"
        class="image-form"
        :aria-label="description"
        :style="{ left: coords.left + 'px', top: coords.top + 'px' }"
        @submit.prevent="save"
        @keydown.esc="close"
      >
        <label>
          Link
          <input v-focus name="src" type="url" required placeholder="https://…" />
        </label>
        <label>
          <span>Alt text <small>(optional)</small></span>
          <input name="alt" />
        </label>
        <div>
          <button type="button" @click="close">Cancel</button>
          <button type="submit">Save</button>
        </div>
      </form>
    </Teleport>`,
});
