// In development, getPos() read while the editor draws throws: at a decoration's
// first render it has no root yet, and inside a flush it reads the previous
// build's tiles. A selector is where that happens; effects and handlers are fine.
import React from "react";
import { Leaf } from "wordgard/doc";
import { Decoration } from "wordgard/editor";
import { basicSchema, blockquote } from "wordgard/schema";
import type { GardState } from "wordgard/state";
import { Blockquote } from "wordgard/types";

import { ReactWordgard } from "../ReactWordgard.js";
import { DecorationRoot } from "../components/DecorationRoot.js";
import { createShape } from "../decorations/ReactShapeType.js";
import { createWidgetType } from "../decorations/ReactWidgetType.js";
import { useEditorEffect } from "../hooks/useEditorEffect.js";
import { useEditorStateSelector } from "../hooks/useEditorStateSelector.js";
import { useNodePos } from "../hooks/useNodePos.js";

const read = { inRender: false };
const effects: number[] = [];

const usePos = () => {
  const getPos = useNodePos();
  useEditorStateSelector((state) => (read.inRender ? getPos() + state.doc.length : 0));
  useEditorEffect(() => {
    effects.push(getPos());
  });
};

const Quote = createShape(({ nodeProps: { contentDOMRef }, children }) => {
  usePos();
  return (
    <DecorationRoot>
      <div ref={contentDOMRef}>{children}</div>
    </DecorationRoot>
  );
});

const MarkerView = () => {
  usePos();
  return <DecorationRoot />;
};

const Marker = createWidgetType<null>({ element: "span", component: MarkerView });

const create = (extra: GardState.Extension) => {
  const parent = document.createElement("div");
  document.body.appendChild(parent);
  const wg = ReactWordgard.create({
    doc: "<p>a</p><blockquote><p>d</p></blockquote>",
    config: [basicSchema(), blockquote(), extra],
    parent,
  });
  wg.flush();
  editors.push(wg);
  return wg;
};

const editors: ReactWordgard[] = [];
afterEach(() => {
  for (const wg of editors.splice(0)) wg.dom.remove();
  read.inRender = false;
  effects.length = 0;
});

describe("getPos() while the editor draws", () => {
  it.each([
    ["a shape", Decoration.Tag.shape(Blockquote, Quote)],
    ["a widget", Decoration.Tag.widget(Blockquote, "start", Marker.of(null))],
  ])("throws in %s's selector, where a position exists", (_what, extra) => {
    const wg = create(extra);
    expect(effects.length).toBeGreaterThan(0);
    read.inRender = true;
    wg.dispatch({ changes: { from: 1, insert: [Leaf.text("x")] } });
    expect(() => wg.flush()).toThrow("getPos() called during render");
  });

  it("reads this build's position in an effect", () => {
    const wg = create(Decoration.Tag.shape(Blockquote, Quote));
    expect(effects).toEqual([3]);
    expect(() => wg.flush()).not.toThrow();
  });
});
