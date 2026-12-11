// Adapted from react-wordgard's demo (demo/main.tsx) for Vue: the same editor, with every kind of
// Vue decoration. The components are templates compiled in the browser (vite.config.ts takes Vue's
// full build), so the demo needs no single-file component tooling.
import "../main.css";

import { computed, createApp, defineComponent, ref } from "vue";
import { Decoration, type Wordgard } from "wordgard/editor";
import { Figure, Image, ImageAlt, ImageSize, Link } from "wordgard/types";

import { docFor } from "../doc.js";
import { Callout, Mention } from "../schema.js";
import {
  WordgardDoc,
  WordgardEditor,
  createWidgetType,
  useEditorEffect,
  useEditorState,
} from "@stesura/vue-wordgard";
import { demoConfig } from "../config.js";
import { InsertImage } from "./InsertImage.js";
import { MentionMenu } from "./MentionMenu.js";
import { TextMenu } from "./TextMenu.js";
import { CalloutShape } from "./decorations/Callout.js";
import { ResizableFigure } from "./decorations/Figure.js";
import { LinkShape } from "./decorations/Link.js";
import { MentionWidget } from "./decorations/Mention.js";

declare global {
  interface Window {
    wg?: Wordgard;
  }
}

// An image drawn by Vue, with state of its own: hovering outlines it.
const VueImage = createWidgetType<string>({
  component: defineComponent({
    props: ["value"],
    setup: () => ({ hover: ref(false) }),
    template: `
      <img
        :src="value"
        :style="hover ? { outline: '2px solid #6af' } : undefined"
        @mouseover="hover = true"
        @mouseout="hover = false"
      />`,
  }),
});

const WordCount = defineComponent({
  setup() {
    const state = useEditorState();
    const words = computed(() => state.value.doc.textContent().split(/\s+/).filter(Boolean).length);
    return { words };
  },
  template: `<p class="word-count">{{ words }} words</p>`,
});

// The editor, for the console.
const Expose = defineComponent(() => {
  useEditorEffect((wg) => {
    window.wg = wg;
  });
  return () => null;
});

const config = demoConfig([
  Decoration.Tag.shape(Callout, CalloutShape),
  Decoration.Tag.shape(Figure, (tag) =>
    ResizableFigure.of({ src: tag.param, alt: tag.mark(ImageAlt), width: tag.mark(ImageSize) })
  ),
  Decoration.Tag.shape(Mention, (tag) => MentionWidget.of(tag.param)),
  Decoration.Tag.shape(Image, (tag) => VueImage.of(tag.param)),
  Decoration.Mark.shape(Link, LinkShape),
]);

const App = defineComponent({
  components: {
    WordgardEditor,
    WordgardDoc,
    Expose,
    InsertImage,
    TextMenu,
    MentionMenu,
    WordCount,
  },
  setup: () => ({ doc: docFor("vue-wordgard", "Vue"), config }),
  template: `
    <WordgardEditor :doc="doc" :config="config">
      <Expose />
      <WordgardDoc />
      <InsertImage />
      <TextMenu />
      <MentionMenu />
      <WordCount />
    </WordgardEditor>`,
});

createApp(App).mount("#editor");
