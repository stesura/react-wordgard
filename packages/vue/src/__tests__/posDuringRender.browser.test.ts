// Adapted from react-wordgard's posDuringRender.browser.test.tsx for Vue: getPos()
// read while the editor draws throws in development, in a `computed` the
// template reads; an effect reads this build's position.
import { computed, defineComponent } from "vue";
import { Leaf } from "wordgard/doc";
import { Decoration } from "wordgard/editor";
import { basicSchema, blockquote } from "wordgard/schema";
import type { GardState } from "wordgard/state";
import { Blockquote, Paragraph } from "wordgard/types";

import { VueWordgard } from "../VueWordgard.js";
import { DecorationRoot } from "../components/DecorationRoot.js";
import { NodeContent } from "../components/NodeContent.js";
import { createShape } from "../decorations/VueShapeType.js";
import { createWidgetType } from "../decorations/VueWidgetType.js";
import { useEditorEffect } from "../hooks/useEditorEffect.js";
import { useEditorState } from "../hooks/useEditorState.js";
import { useNodePos } from "../hooks/useNodePos.js";

const read = { inRender: false };
const effects: number[] = [];

const usePos = () => {
  const getPos = useNodePos();
  const state = useEditorState();
  useEditorEffect(() => {
    effects.push(getPos());
  });
  return computed(() => (read.inRender ? getPos() + state.value.doc.length : 0));
};

const Quote = createShape(
  defineComponent({
    props: ["nodeProps"],
    components: { DecorationRoot, NodeContent },
    setup: () => ({ at: usePos() }),
    template: `<DecorationRoot :data-at="at"><NodeContent as="div" /></DecorationRoot>`,
  })
);

const Marker = createWidgetType<null>({
  element: "span",
  component: defineComponent({
    props: ["value"],
    components: { DecorationRoot },
    setup: () => ({ at: usePos() }),
    template: `<DecorationRoot :data-at="at" />`,
  }),
});

const create = (extra: GardState.Extension) => {
  const parent = document.createElement("div");
  document.body.appendChild(parent);
  const wg = VueWordgard.create({
    doc: "<p>a</p><blockquote><p>d</p></blockquote>",
    config: [basicSchema(), blockquote(), extra],
    parent,
  });
  wg.flush();
  editors.push(wg);
  return wg;
};

const editors: VueWordgard[] = [];
afterEach(() => {
  for (const wg of editors.splice(0)) wg.dom.remove();
  read.inRender = false;
  effects.length = 0;
});

describe("getPos() while the editor draws", () => {
  // Vue draws inside the flush what it mounts; what it keeps follows the state
  // after the flush, where the position is this build's.
  it.each([
    ["a shape", Decoration.Tag.shape(Blockquote, Quote)],
    ["a widget", Decoration.Tag.widget(Blockquote, "start", Marker.of(null))],
  ])("throws in %s's computed, drawn anew in a flush", async (_what, extra) => {
    const wg = create(extra);
    await vi.waitFor(() => expect(effects.length).toBeGreaterThan(0));
    read.inRender = true;
    wg.dispatch({
      changes: { from: 0, insert: [Blockquote.create([Paragraph.create([Leaf.text("q")])])] },
    });
    expect(() => wg.flush()).toThrow("getPos() called during render");
  });

  it("lets a kept decoration's computed follow the state after the flush", async () => {
    const wg = create(Decoration.Tag.shape(Blockquote, Quote));
    await vi.waitFor(() => expect(effects).toEqual([3]));
    read.inRender = true;
    wg.dispatch({ changes: { from: 1, insert: [Leaf.text("x")] } });
    expect(() => wg.flush()).not.toThrow();
  });

  it("reads this build's position in an effect", async () => {
    create(Decoration.Tag.shape(Blockquote, Quote));
    await vi.waitFor(() => expect(effects).toEqual([3]));
  });
});
