// The resizable figure (figureResize.ts), drawn by React.
import React, { type PointerEvent, forwardRef, useRef, useState } from "react";

import {
  type WidgetComponentProps,
  createWidgetType,
  useEditorEventCallback,
  useIsNodeSelected,
  useMergedDOMRefs,
  useNodePos,
  useStopEvent,
} from "@stesura/react-wordgard";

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
} from "../figureResize.js";

const FigureView = forwardRef<HTMLElement, WidgetComponentProps<FigureValue>>(
  ({ value: { src, alt, width }, className, ...props }, ref) => {
    const getPos = useNodePos();
    const selected = useIsNodeSelected();
    const figureRef = useRef<HTMLElement>(null);
    const imgRef = useRef<HTMLImageElement>(null);
    // In a ref too: pointer moves can come before the render that follows
    // the pointerdown.
    const dragRef = useRef<Drag | null>(null);
    const [drag, setDrag] = useState<Drag | null>(null);
    const update = (next: Drag | null) => {
      dragRef.current = next;
      setDrag(next);
    };

    useStopEvent(onHandle);

    const commit = useEditorEventCallback((wg, done: Drag) => commitDrag(wg, getPos, done));

    const start = (sign: number) => (event: PointerEvent) => {
      const next = startDrag(event, imgRef.current, sign);
      if (next) update(next);
    };
    const move = (event: PointerEvent) => {
      const next = dragTo(dragRef.current, event, figureRef.current);
      if (next) update(next);
    };
    const end = (keep: boolean) => (event: PointerEvent) => {
      const current = dragRef.current;
      if (!endsDrag(current, event)) return;
      update(null);
      if (keep) commit(current);
    };

    const shown = drag?.width ?? width;
    return (
      <figure
        {...props}
        ref={useMergedDOMRefs(ref, figureRef)}
        className={`resizable ${selected || drag ? "active" : ""} ${className ?? ""}`}
      >
        <span className="resize-frame">
          <img ref={imgRef} src={src} alt={alt} draggable={false} style={{ width: shown }} />
          {handles.map(({ name, sign }) => (
            <span
              key={name}
              className={`resize-handle ${name}`}
              aria-hidden="true"
              onPointerDown={start(sign)}
              onPointerMove={move}
              onPointerUp={end(true)}
              onPointerCancel={end(false)}
            />
          ))}
          {drag && <span className="resize-label">{drag.width} px</span>}
        </span>
      </figure>
    );
  }
);

export const ResizableFigure = createWidgetType({
  eq: figureEq,
  component: FigureView,
});
