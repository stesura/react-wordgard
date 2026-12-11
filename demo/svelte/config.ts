// Adapted from react-wordgard's demo (demo/main.tsx, by way of vue-wordgard's demo/vue/main.ts) for
// Svelte: the demo's configuration, with one Svelte decoration of each kind.
import { Decoration } from "wordgard/editor";
import { Figure, Image, ImageAlt, ImageSize, Link } from "wordgard/types";

import { Callout, Mention } from "../schema.js";
import { createMarkShape, createShape, createWidgetType } from "@stesura/svelte-wordgard";
import CalloutView from "./decorations/Callout.svelte";
import FigureView from "./decorations/Figure.svelte";
import LinkView from "./decorations/Link.svelte";
import MentionView from "./decorations/Mention.svelte";
import Picture from "./decorations/Picture.svelte";
import { type FigureValue, figureEq } from "../figureResize.js";
import { demoConfig } from "../config.js";

const CalloutShape = createShape(CalloutView);
const LinkShape = createMarkShape(LinkView, { element: "a" });
const ResizableFigure = createWidgetType<FigureValue>({
  eq: figureEq,
  component: FigureView,
  element: "figure",
});
const MentionWidget = createWidgetType<string>({ component: MentionView });
const PictureWidget = createWidgetType<string>({ component: Picture, element: "img" });

export const config = demoConfig([
  Decoration.Tag.shape(Callout, CalloutShape),
  Decoration.Tag.shape(Figure, (tag) =>
    ResizableFigure.of({ src: tag.param, alt: tag.mark(ImageAlt), width: tag.mark(ImageSize) })
  ),
  Decoration.Tag.shape(Mention, (tag) => MentionWidget.of(tag.param)),
  Decoration.Tag.shape(Image, (tag) => PictureWidget.of(tag.param)),
  Decoration.Mark.shape(Link, LinkShape),
]);
