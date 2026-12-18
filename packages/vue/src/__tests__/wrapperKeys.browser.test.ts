// The wrapper-key scenarios (test/wrapper-keys.ts) on Vue's renderer.
import { defineComponent, h, onMounted } from "vue";
import { Decoration, type Wordgard } from "wordgard/editor";
import { basicSchema, image } from "wordgard/schema";
import { Image } from "wordgard/types";

import { wrapperKeyCases } from "../../../../test/wrapper-keys.js";
import { VueWordgard } from "../VueWordgard.js";
import { DecorationRoot } from "../components/DecorationRoot.js";
import { createShape } from "../decorations/VueShapeType.js";

let mounted = 0;

const ImageShape = createShape(
  defineComponent({
    setup: () => {
      onMounted(() => {
        mounted++;
      });
      return () => h(DecorationRoot);
    },
  })
);

const editors: Wordgard[] = [];
afterEach(() => {
  for (const wg of editors.splice(0)) wg.dom.remove();
  mounted = 0;
});

describe("Wrapper keys", () => {
  wrapperKeyCases({
    create: ({ doc, state, config = [] }) => {
      const parent = document.createElement("div");
      document.body.appendChild(parent);
      const wg = state
        ? VueWordgard.create({ state, parent })
        : VueWordgard.create({ doc, config: [basicSchema(), image(), config], parent });
      wg.flush();
      editors.push(wg);
      return wg;
    },
    image: Decoration.Tag.shape(Image, ImageShape),
    mounts: () => mounted,
  });
});
