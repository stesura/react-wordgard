<!--
  Adapted from react-wordgard's demo (demo/decorations/Figure.tsx, by way of vue-wordgard's) for
  Svelte: the resizable figure (figureResize.ts), drawn by Svelte. A widget drawing the figure node:
  the node's attributes (its alt and size, the selection's class) come in the props, for its root.
-->
<script lang="ts">
  import {
    type WidgetComponentProps,
    useIsNodeSelected,
    useNodePos,
    useStopEvent,
    useWordgard,
  } from "@stesura/svelte-wordgard";
  import {
    type Drag,
    type FigureValue,
    commitDrag,
    dragTo,
    endsDrag,
    handles,
    onHandle,
    startDrag,
  } from "../../figureResize.js";

  let { value, class: className, ...rest }: WidgetComponentProps<FigureValue> = $props();
  const wg = useWordgard();
  const getPos = useNodePos();
  const selected = useIsNodeSelected();
  let figure = $state<HTMLElement | null>(null);
  let img = $state<HTMLImageElement | null>(null);
  let drag = $state.raw<Drag | null>(null);

  useStopEvent(onHandle);

  const start = (sign: number, event: PointerEvent) => {
    drag = startDrag(event, img, sign) ?? drag;
  };
  const move = (event: PointerEvent) => {
    drag = dragTo(drag, event, figure) ?? drag;
  };
  const end = (keep: boolean, event: PointerEvent) => {
    const current = drag;
    if (!endsDrag(current, event)) return;
    drag = null;
    if (keep) commitDrag(wg, getPos, current);
  };

  const width = $derived.by(() => {
    const shown = drag?.width ?? value.width;
    return shown == null ? undefined : `${shown}px`;
  });
</script>

<figure
  {...rest}
  bind:this={figure}
  class={[
    typeof className == "string" && className,
    "resizable",
    (selected.current || drag) && "active",
  ]}
>
  <span class="resize-frame">
    <img bind:this={img} src={value.src} alt={value.alt} draggable="false" style:width />
    {#each handles as { name, sign } (name)}
      <span
        class={["resize-handle", name]}
        aria-hidden="true"
        onpointerdown={(event) => start(sign, event)}
        onpointermove={move}
        onpointerup={(event) => end(true, event)}
        onpointercancel={(event) => end(false, event)}
      ></span>
    {/each}
    {#if drag}<span class="resize-label">{drag.width} px</span>{/if}
  </span>
</figure>
