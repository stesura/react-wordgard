// Adapted from Wordgard's demo (demo/demo.ts in its repo), on react-wordgard's components, with
// every kind of React decoration. Tables come without their extension's cell selection.
import "./main.css";

import React, { StrictMode, forwardRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Decoration, type Wordgard } from "wordgard/editor";
import { Figure, Image, ImageAlt, ImageSize, Link } from "wordgard/types";

import {
  WordgardDoc,
  WordgardEditor,
  createWidgetType,
  useEditorEffect,
  useEditorStateSelector,
} from "@stesura/react-wordgard";
import { demoConfig } from "./config.js";
import { InsertImage } from "./InsertImage.js";
import { MentionMenu } from "./MentionMenu.js";
import { TextMenu } from "./TextMenu.js";
import { CalloutShape } from "./decorations/Callout.js";
import { ResizableFigure } from "./decorations/Figure.js";
import { LinkShape } from "./decorations/Link.js";
import { MentionWidget } from "./decorations/Mention.js";
import { doc } from "./doc.js";
import { Callout, Mention } from "./schema.js";

declare global {
  interface Window {
    wg?: Wordgard;
  }
}

// An image drawn by React, with state of its own: hovering outlines it.
const ImageView = forwardRef<HTMLImageElement, { value: string }>(({ value }, ref) => {
  const [hover, setHover] = useState(false);
  return (
    <img
      ref={ref}
      src={value}
      style={hover ? { outline: "2px solid #6af" } : undefined}
      onMouseOver={() => setHover(true)}
      onMouseOut={() => setHover(false)}
    />
  );
});
const ReactImage = createWidgetType({ component: ImageView });

const WordCount = () => {
  const words = useEditorStateSelector(
    (state) => state.doc.textContent().split(/\s+/).filter(Boolean).length
  );
  return <p className="word-count">{words} words</p>;
};

// The editor, for the console.
const Expose = () => {
  useEditorEffect((wg) => {
    window.wg = wg;
  }, []);
  return null;
};

const config = demoConfig([
  Decoration.Tag.shape(Callout, CalloutShape),
  Decoration.Tag.shape(Figure, (tag) =>
    ResizableFigure.of({ src: tag.param, alt: tag.mark(ImageAlt), width: tag.mark(ImageSize) })
  ),
  Decoration.Tag.shape(Mention, (tag) => MentionWidget.of(tag.param)),
  Decoration.Tag.shape(Image, (tag) => ReactImage.of(tag.param)),
  Decoration.Mark.shape(Link, LinkShape),
]);

const root = document.getElementById("editor");
if (!root) throw new Error("No #editor element");

createRoot(root).render(
  <StrictMode>
    <WordgardEditor doc={doc} config={config}>
      <Expose />
      <WordgardDoc />
      <InsertImage />
      <TextMenu />
      <MentionMenu />
      <WordCount />
    </WordgardEditor>
  </StrictMode>
);
