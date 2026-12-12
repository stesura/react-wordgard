// Adapted from react-wordgard's demo (demo/decorations/Figure.tsx) for Vue: the resizable figure
// (figureResize.ts), drawn by Vue.
import { computed, defineComponent, ref, shallowRef } from "vue";

import {
  createWidgetType,
  useDecorationAttrs,
  useIsNodeSelected,
  useNodePos,
  useStopEvent,
  useWordgard,
} from "@stesura/vue-wordgard";

import {
  type Drag,
  type FigureValue,
  commitDrag,
  dragTo,
  endsDrag,
  figureEq,
  handles,
  onHandle,
  startDrag,
} from "../../figureResize.js";

// The node's attributes (its alt and size, the selection's class) fall
// through to the figure.
const FigureView = defineComponent({
  props: ["value"],
  setup(props: { value: FigureValue }) {
    const wg = useWordgard();
    const getPos = useNodePos();
    const selected = useIsNodeSelected();
    const attrs = useDecorationAttrs();
    const figure = ref<HTMLElement | null>(null);
    const img = ref<HTMLImageElement | null>(null);
    const drag = shallowRef<Drag | null>(null);

    useStopEvent(onHandle);

    const start = (sign: number, event: PointerEvent) => {
      drag.value = startDrag(event, img.value, sign) ?? drag.value;
    };
    const move = (event: PointerEvent) => {
      drag.value = dragTo(drag.value, event, figure.value) ?? drag.value;
    };
    const end = (keep: boolean, event: PointerEvent) => {
      const current = drag.value;
      if (!endsDrag(current, event)) return;
      drag.value = null;
      if (keep) commitDrag(wg, getPos, current);
    };

    const width = computed(() => {
      const shown = drag.value?.width ?? props.value.width;
      return shown == null ? undefined : `${shown}px`;
    });
    return { attrs, figure, img, drag, selected, handles, start, move, end, width };
  },
  template: `
    <figure v-bind="attrs" ref="figure" :class="['resizable', { active: selected || drag }]">
      <span class="resize-frame">
        <img ref="img" :src="value.src" :alt="value.alt" draggable="false" :style="{ width }" />
        <span
          v-for="{ name, sign } in handles"
          :key="name"
          :class="['resize-handle', name]"
          aria-hidden="true"
          @pointerdown="start(sign, $event)"
          @pointermove="move"
          @pointerup="end(true, $event)"
          @pointercancel="end(false, $event)"
        />
        <span v-if="drag" class="resize-label">{{ drag.width }} px</span>
      </span>
    </figure>`,
});

export const ResizableFigure = createWidgetType<FigureValue>({
  eq: figureEq,
  component: FigureView,
});
