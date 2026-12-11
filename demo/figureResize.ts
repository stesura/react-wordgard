// The demo's resizable figure, shared by its React, Vue and Svelte figure widgets: a block image
// resized by dragging its handles, after Stesura's ImageResizeFrame, simplified: width only
// (Wordgard's ImageSize mark), the image itself previews the drag, and the size commits once, on
// release.
import type { Wordgard } from "wordgard/editor";
import { ImageSize } from "wordgard/types";

// What the figure widget draws.
export type FigureValue = { src: string; alt: string | undefined; width: number | undefined };

export const figureEq = (a: FigureValue, b: FigureValue) =>
  a.src == b.src && a.alt == b.alt && a.width == b.width;

const MIN_WIDTH = 50;

// -1 for the handles that grow the image leftwards.
export const handles = [
  { name: "top-left", sign: -1 },
  { name: "top-right", sign: 1 },
  { name: "left", sign: -1 },
  { name: "right", sign: 1 },
  { name: "bottom-left", sign: -1 },
  { name: "bottom-right", sign: 1 },
];

export type Drag = {
  pointerId: number;
  startX: number;
  startWidth: number;
  sign: number;
  width: number;
};

// What the handlers read of a pointer event, React's or the DOM's.
type Pointer = {
  readonly button: number;
  readonly pointerId: number;
  readonly clientX: number;
  readonly currentTarget: EventTarget | null;
  preventDefault: () => void;
};

// For useStopEvent: Wordgard would start a selection or a node drag from the
// handles.
export const onHandle = (_wg: Wordgard, event: Event) =>
  event.target instanceof Element && !!event.target.closest(".resize-handle");

// The drag a pointerdown on a handle starts, or null.
export const startDrag = (event: Pointer, img: HTMLImageElement | null, sign: number) => {
  const { currentTarget } = event;
  if (event.button != 0 || !img || !(currentTarget instanceof Element)) return null;
  event.preventDefault();
  currentTarget.setPointerCapture(event.pointerId);
  const startWidth = img.getBoundingClientRect().width;
  return { pointerId: event.pointerId, startX: event.clientX, startWidth, sign, width: startWidth };
};

// The drag after a pointer move, or null when the move isn't its.
export const dragTo = (drag: Drag | null, event: Pointer, figure: Element | null) => {
  if (!drag || event.pointerId != drag.pointerId) return null;
  // The figure's container: the figure itself has the committed width.
  const max = figure?.parentElement?.clientWidth ?? Infinity;
  const next = drag.startWidth + drag.sign * (event.clientX - drag.startX);
  return { ...drag, width: Math.round(Math.min(max, Math.max(MIN_WIDTH, next))) };
};

// Whether a pointer up or cancel ends the drag.
export const endsDrag = (drag: Drag | null, event: Pointer): drag is Drag =>
  !!drag && event.pointerId == drag.pointerId;

// Commits the drag's width, once, on release.
export const commitDrag = (wg: Wordgard, getPos: () => number, drag: Drag) => {
  if (drag.width != drag.startWidth)
    wg.dispatch({
      changes: { from: getPos(), add: ImageSize.of(drag.width) },
      userEvent: "image.resize",
    });
};
