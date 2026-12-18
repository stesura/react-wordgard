// Wrapper keys, shared by the React and Vue suites: a wrapper or text run added or removed in a
// paragraph mounts that view only, and its later siblings keep their DOM. Highlights land as range
// wrappers, a styled run is a text attribute (a spanning <span>), and an image is a component
// shape counting its mounts.
import { Decoration, Widget, type Wordgard } from "wordgard/editor";
import { GardState, Transaction } from "wordgard/state";

import { composeIn, drawn, typeInto } from "./editing.js";

export type WrapperKeysSetup = {
  // An editor drawing `doc` with basicSchema, image() and `config`.
  readonly create: (spec: {
    doc?: string;
    state?: GardState;
    config?: GardState.Extension;
  }) => Wordgard;
  // The component shape of images, and how often it mounted.
  readonly image: GardState.Extension;
  readonly mounts: () => number;
};

type Highlight = { from: number; to: number; class?: string };

const setHighlights = Transaction.Effect.define<readonly Highlight[]>();

const highlights = GardState.Field.define({
  create: (): readonly Highlight[] => [],
  // Typing at a highlight's end extends it, as a composition in it does.
  update: (value: readonly Highlight[], tr: Transaction) =>
    tr.effects.find((effect) => effect.is(setHighlights))?.value ??
    value.map((range) => ({
      ...range,
      from: tr.changes.mapPos(range.from, 1),
      to: tr.changes.mapPos(range.to, 1),
    })),
});

const highlightSource = Decoration.Range.source.of((state) =>
  Decoration.Range.set(
    state
      .field(highlights)
      .map(({ from, to, class: name = "err" }): [Decoration.Range, number, number] => [
        Decoration.Range.wrapper("mark", { attributes: { class: name } }),
        from,
        to,
      ])
  )
);

// A styled run over [from, to).
const styled = (from: number, to: number) =>
  Decoration.Range.source.of(() =>
    Decoration.Range.set([[Decoration.Range.attribute("class", "s"), from, to]])
  );

const Label = Widget.define<string>({
  render: (text) => {
    const span = document.createElement("span");
    span.className = "label";
    span.textContent = text;
    return span;
  },
});

const labelAt = (pos: number, side: number) =>
  Decoration.Point.source.of(() =>
    Decoration.Point.set([[Decoration.Point.widget(Label.of("w"), { side }), pos]])
  );

const nodesIn = (root: Node) => {
  const found: Node[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) found.push(walker.currentNode);
  return found;
};

const describeNode = (node: Node) =>
  node instanceof Element ? node.tagName.toLowerCase() : JSON.stringify(node.textContent);

// The nodes in the editor that weren't there before `update`.
const mountedBy = (wg: Wordgard, update: () => void) => {
  const before = new Set(nodesIn(wg.contentDOM));
  update();
  return nodesIn(wg.contentDOM)
    .filter((node) => !before.has(node))
    .map(describeNode);
};

const element = (wg: Wordgard, selector: string, index = 0) => {
  const found = wg.contentDOM.querySelectorAll(selector)[index];
  if (!found) throw new Error(`No ${selector} at ${index}`);
  return found;
};

const textOf = (node: Node) => {
  const text = node.firstChild;
  if (!(text instanceof Text)) throw new Error("No text");
  return text;
};

// A strong run, a styled run, a strong run holding an image, and an image.
// Positions: a 1, b 2, c 3, d 4, e 5, f 6, image 7, g 8, image 9, h 10.
const doc = `<p>a<strong>b</strong>cde<strong>f<img src="data:,x"></strong>g<img src="data:,y">h</p>`;

export const wrapperKeyCases = ({ create, image, mounts }: WrapperKeysSetup) => {
  // React's and Vue's duplicate-key warnings, passed through like the rest.
  let spies: { mock: { calls: unknown[][] }; mockRestore: () => void }[] = [];
  beforeEach(() => {
    spies = [vi.spyOn(console, "error"), vi.spyOn(console, "warn")];
  });
  afterEach(() => {
    const messages = spies.flatMap((spy) =>
      spy.mock.calls.map((args) => args.map(String).join(" "))
    );
    for (const spy of spies) spy.mockRestore();
    expect(messages.filter((message) => /same key|duplicate key/i.test(message))).toEqual([]);
  });

  const editor = (content: string, ...config: GardState.Extension[]) =>
    create({ doc: content, config: [image, highlights, highlightSource, ...config] });

  const fresh = (wg: Wordgard) => drawn(create({ state: wg.state }));

  const highlight = (wg: Wordgard, ...ranges: Highlight[]) =>
    mountedBy(wg, () => {
      wg.dispatch({ effects: setHighlights.of(ranges) });
      wg.flush();
    });

  // What must survive a highlight added before them: the second strong run,
  // its text and image, and what follows.
  const later = (wg: Wordgard) => {
    const strong = element(wg, "strong", 1);
    const [g, img, h] = [...(wg.contentDOM.firstChild?.childNodes ?? [])].slice(-3);
    return [strong, textOf(strong), element(wg, "img", 0), g, img, h];
  };

  const stillThere = (nodes: readonly (Node | undefined)[]) =>
    nodes.map((node) => !!node?.isConnected);

  it("keep the later siblings when a highlight splits a styled run", () => {
    const wg = editor(doc, styled(3, 6));
    const kept = later(wg);
    const images = mounts();
    expect(highlight(wg, { from: 4, to: 5 })).toEqual(["mark", "span", '"d"', "span", '"e"']);
    expect(stillThere(kept)).toEqual(kept.map(() => true));
    expect(mounts()).toBe(images);
    expect(drawn(wg)).toEqual(fresh(wg));
    // A fresh editor mounts its own images.
    const counted = mounts();
    expect(highlight(wg)).toEqual([]);
    expect(stillThere(kept)).toEqual(kept.map(() => true));
    expect(mounts()).toBe(counted);
    expect(drawn(wg)).toEqual(fresh(wg));
  });

  it("keep the later siblings when a highlight lands before a wrapper", () => {
    const wg = editor(doc, styled(3, 6));
    const kept = later(wg);
    const first = element(wg, "strong");
    const images = mounts();
    expect(highlight(wg, { from: 1, to: 2 })).toEqual(["mark", '"a"']);
    expect(stillThere([...kept, first])).toEqual([...kept, first].map(() => true));
    expect(mounts()).toBe(images);
    expect(drawn(wg)).toEqual(fresh(wg));
    expect(highlight(wg)).toEqual(['"a"']);
    expect(stillThere([...kept, first])).toEqual([...kept, first].map(() => true));
    expect(drawn(wg)).toEqual(fresh(wg));
  });

  it("keep the later siblings when a highlight lands at a styled run's edge, beside a wrapper", () => {
    const wg = editor(doc, styled(3, 6));
    const kept = later(wg);
    const images = mounts();
    // "e": the styled run's end, before the second strong run.
    expect(highlight(wg, { from: 5, to: 6 })).toEqual(["mark", "span", '"e"']);
    expect(stillThere(kept)).toEqual(kept.map(() => true));
    expect(mounts()).toBe(images);
    expect(drawn(wg)).toEqual(fresh(wg));
    expect(highlight(wg)).toEqual([]);
    expect(stillThere(kept)).toEqual(kept.map(() => true));
    expect(drawn(wg)).toEqual(fresh(wg));
  });

  it("keep a widget beside a wrapper when a highlight lands before it", () => {
    const wg = editor(doc, styled(3, 6), labelAt(6, -1), labelAt(6, 1));
    const kept = [...later(wg), ...wg.contentDOM.querySelectorAll(".label")];
    expect(kept).toHaveLength(8);
    expect(highlight(wg, { from: 4, to: 5 })).toEqual(["mark", "span", '"d"', "span", '"e"']);
    expect(stillThere(kept)).toEqual(kept.map(() => true));
    expect(drawn(wg)).toEqual(fresh(wg));
    expect(highlight(wg)).toEqual([]);
    expect(stillThere(kept)).toEqual(kept.map(() => true));
    expect(drawn(wg)).toEqual(fresh(wg));
  });

  it("mount one highlight inserted before two equal ones", () => {
    // Positions: a 1 … g 7.
    const wg = editor("<p>abcdefg</p>");
    highlight(wg, { from: 3, to: 4 }, { from: 5, to: 6 });
    const marks = [element(wg, "mark", 0), element(wg, "mark", 1)];
    const texts = marks.map(textOf);
    // The new mark, and the run it splits: "a" in it, "b" after it.
    expect(highlight(wg, { from: 1, to: 2 }, { from: 3, to: 4 }, { from: 5, to: 6 })).toEqual([
      "mark",
      '"a"',
      '"b"',
    ]);
    expect([element(wg, "mark", 1), element(wg, "mark", 2)]).toEqual(marks);
    expect(marks.map(textOf)).toEqual(texts);
    expect(drawn(wg)).toEqual(fresh(wg));
  });

  it("patch a highlight's attributes under the caret", () => {
    const wg = editor("<p>abcdefg</p>");
    highlight(wg, { from: 2, to: 5 });
    const mark = element(wg, "mark");
    const text = textOf(mark);
    wg.focus();
    wg.dispatch({ selection: { anchor: 3 } });
    wg.flush();
    const selection = document.getSelection();
    expect([selection?.anchorNode, selection?.anchorOffset]).toEqual([text, 1]);
    expect(highlight(wg, { from: 2, to: 5, class: "err active" })).toEqual([]);
    expect(element(wg, "mark")).toBe(mark);
    expect(mark.className).toBe("err active");
    expect([selection?.anchorNode, selection?.anchorOffset]).toEqual([text, 1]);
    expect(wg.state.selection.anchor).toBe(3);
    expect(drawn(wg)).toEqual(fresh(wg));
  });

  it("keep the text node typed in before highlights", () => {
    const wg = editor(doc);
    highlight(wg, { from: 4, to: 5 }, { from: 8, to: 9 });
    const kept = later(wg);
    const first = textOf(element(wg, "p"));
    const added = mountedBy(wg, () => {
      typeInto(wg, first, 1, "x");
      wg.flush();
    });
    expect(added).toEqual([]);
    expect(first.data).toBe("ax");
    expect(stillThere(kept)).toEqual(kept.map(() => true));
    expect(drawn(wg)).toEqual(fresh(wg));
  });

  it("keep a composition through highlights landing before and after it, among equal ones", () => {
    // Positions: a 1 … h 8. The composition goes on in the second highlight.
    const wg = editor("<p>abcdefgh</p>");
    highlight(wg, { from: 2, to: 3 }, { from: 6, to: 7 });
    const node = textOf(element(wg, "mark", 1));
    const composition = composeIn(wg, node);
    composition.update(1, "x");
    wg.flush();
    expect(textOf(element(wg, "mark", 1))).toBe(node);
    // An equal highlight before it: "f" and "x" are at 6 and 7.
    highlight(wg, { from: 2, to: 3 }, { from: 4, to: 5 }, { from: 6, to: 8 });
    expect(textOf(element(wg, "mark", 2))).toBe(node);
    composition.update(2, "y");
    wg.flush();
    // And one after it, on "h", now at 10.
    highlight(wg, { from: 2, to: 3 }, { from: 4, to: 5 }, { from: 6, to: 9 }, { from: 10, to: 11 });
    expect(textOf(element(wg, "mark", 2))).toBe(node);
    composition.update(3, "z");
    wg.flush();
    composition.end();
    wg.flush();
    expect(textOf(element(wg, "mark", 2))).toBe(node);
    expect(wg.state.doc.textContent()).toBe("abcdefxyzgh");
    expect(drawn(wg)).toEqual(fresh(wg));
  });

  it("keep a composition's wrapper and text node after it ends, the wrapper begun before it", () => {
    const wg = editor("<p><em>a<strong>b</strong>cd</em></p>");
    const em = element(wg, "em");
    const node = em.lastChild;
    if (!(node instanceof Text)) throw new Error("No text");
    const composition = composeIn(wg, node);
    composition.update(2, "x");
    wg.flush();
    const added = mountedBy(wg, () => {
      composition.end();
      wg.flush();
    });
    expect(added).toEqual([]);
    expect(element(wg, "em")).toBe(em);
    expect(em.lastChild).toBe(node);
    expect(drawn(wg)).toEqual(fresh(wg));
  });
};
