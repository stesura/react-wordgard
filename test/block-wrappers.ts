// Wrappers around runs of blocks, shared by the React and Vue suites: an update keeps the ones it
// doesn't touch whole (iterDeco's keptEnds, tile.ts's wrapperTile), and must still draw what a
// fresh view does.
import { Leaf, Mark } from "wordgard/doc";
import { Decoration, Widget, Wordgard } from "wordgard/editor";
import { blockDoc, blockquote, horizontalRule, inlineMarks, paragraph } from "wordgard/schema";
import { GardState, Transaction } from "wordgard/state";
import { HorizontalRule, Paragraph, Strong } from "wordgard/types";

import { docTileOf, drawing } from "./tiles.js";

type Run = { id: number; from: number; to: number };

const wrapper = (id: number) =>
  Decoration.Range.wrapper("div", {
    scope: "all",
    attributes: { "data-run": String(id) },
    rank: 0,
  });
const rangesOf = (runs: readonly Run[]) =>
  Decoration.Range.set(runs.map(({ id, from, to }) => [wrapper(id), from, to]));

const setRuns = Transaction.Effect.define<readonly Run[]>();
// What a view mounted afresh starts with: another view's decorations.
let initial: { runs: Decoration.Range.Set; labels: Decoration.Point.Set } | null = null;

const runsField = GardState.Field.define({
  create: () => initial?.runs ?? Decoration.Range.set([]),
  update: (set: Decoration.Range.Set, tr: Transaction) => {
    const found = tr.effects.find((effect) => effect.is(setRuns));
    return found ? rangesOf(found.value) : set.map(tr.changes);
  },
  provide: (field) => Decoration.Range.source.of((state) => state.field(field)),
});

const setLabels = Transaction.Effect.define<readonly number[]>();
const Label = Widget.define<string>({
  render: (text) =>
    Object.assign(document.createElement("span"), { className: "w", textContent: text }),
});
const labelsField = GardState.Field.define({
  create: () => initial?.labels ?? Decoration.Point.set([]),
  update: (set: Decoration.Point.Set, tr: Transaction) => {
    const found = tr.effects.find((effect) => effect.is(setLabels));
    return found
      ? Decoration.Point.set(
          found.value.map((pos) => [Decoration.Point.widget(Label.of("w"), { side: 1 }), pos])
        )
      : set.map(tr.changes);
  },
  provide: (field) => Decoration.Point.source.of((state) => state.field(field)),
});

// An element around blocks, from the document instead of a decoration.
const Boxed = Mark.define("Boxed", {
  shape: { element: "section" },
  target: [HorizontalRule, Paragraph],
});

const random = (seed: number) => () => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return seed / 0x7fffffff;
};

const mount = (
  create: (spec: Wordgard.Spec) => Wordgard,
  doc: Wordgard.Spec["doc"],
  extra: GardState.Extension = []
) => {
  const parent = document.createElement("div");
  document.body.appendChild(parent);
  const config = [
    blockDoc(),
    paragraph(),
    blockquote(),
    horizontalRule(),
    inlineMarks(),
    GardState.schemaElement.of([Boxed]),
    runsField,
    labelsField,
    extra,
  ];
  const wg = create({ doc, config, parent });
  wg.flush();
  return wg;
};

// What a view shows, drawn from scratch.
const afresh = (create: (spec: Wordgard.Spec) => Wordgard, { state }: Wordgard) => {
  initial = { runs: state.field(runsField), labels: state.field(labelsField) };
  const wg = mount(create, state.doc);
  initial = null;
  const drawn = drawing(wg);
  wg.dom.parentElement?.remove();
  return drawn;
};

// Where the document's blocks start, and where the last one ends.
const edgesOf = ({ doc }: GardState) => {
  const edges = [0];
  for (const { length } of doc.content) edges.push((edges.at(-1) ?? 0) + length);
  return edges;
};

// Runs of 1 to 5 blocks under few ids, so equal ones often meet, some ending inside a block.
const randomRuns = (edges: readonly number[], int: (n: number) => number) => {
  const runs: Run[] = [];
  for (let i = int(3); i < edges.length - 1;) {
    const end = Math.min(edges.length - 1, i + 1 + int(5));
    // Never empty: a rule is one long.
    const inside = int(6) || end == i + 1 ? 0 : 1;
    if (int(5)) runs.push({ id: int(3), from: edges[i] ?? 0, to: (edges[end] ?? 0) - inside });
    i = end;
  }
  return runs;
};

type Edit = (state: GardState, int: (n: number) => number) => Transaction.Spec;

const edge = (state: GardState, int: (n: number) => number) => {
  const edges = edgesOf(state);
  return edges[int(edges.length)] ?? 0;
};

const oneBlock = (state: GardState, int: (n: number) => number) => {
  const edges = edgesOf(state);
  const i = int(edges.length - 1);
  return { from: edges[i] ?? 0, to: edges[i + 1] ?? 0 };
};

// The content of one of the document's own paragraphs, or its start's when it
// has none.
const textRange = (state: GardState, int: (n: number) => number) => {
  const edges = edgesOf(state);
  const found = state.doc.content.flatMap((child, i) => {
    const from = (edges[i] ?? 0) + 1;
    return child.isPlot && child.isTextblock ? [{ from, to: from + child.contentLength }] : [];
  });
  return found[int(found.length)];
};

const newParagraph: Edit = (state, int) => ({
  changes: { from: edge(state, int), insert: [Paragraph.create([Leaf.text("new")])] },
});

const type: Edit = (state, int) => {
  const text = textRange(state, int);
  if (!text) return newParagraph(state, int);
  const from = text.from + int(text.to - text.from + 1);
  return { changes: { from, insert: [Leaf.text("x")] } };
};

const edits: Record<string, Edit> = {
  runs: (state, int) => ({ effects: setRuns.of(randomRuns(edgesOf(state), int)) }),
  labels: (state, int) => ({
    effects: setLabels.of([edge(state, int), edge(state, int)].sort((a, b) => a - b)),
  }),
  rule: (state, int) => ({ changes: { from: edge(state, int), insert: [HorizontalRule] } }),
  "no labels": () => ({ effects: setLabels.of([]) }),
  box: (state, int) => ({ changes: { ...oneBlock(state, int), add: Boxed } }),
  unbox: (state) => ({ changes: { from: 0, to: state.doc.length, remove: Boxed } }),
  // From inside a paragraph to inside the next one, when that's one too.
  join: (state, int) => {
    const from = textRange(state, int);
    const next = from && state.doc.nodeAt(from.to + 1);
    if (!from || !next?.isPlot || !next.isTextblock) return type(state, int);
    return { changes: { from: from.to, to: from.to + 2 + Math.min(1, next.contentLength) } };
  },
  paragraph: newParagraph,
  // 1 to 3 blocks, while enough are left.
  delete: (state, int) => {
    const edges = edgesOf(state);
    if (edges.length < 12) return newParagraph(state, int);
    const i = int(edges.length - 1);
    const to = edges[Math.min(edges.length - 1, i + 1 + int(3))] ?? 0;
    return { changes: { from: edges[i] ?? 0, to } };
  },
  bold: (state, int) => {
    const text = textRange(state, int);
    return text && text.to > text.from ? { changes: { ...text, add: Strong } } : type(state, int);
  },
  empty: (state, int) => {
    const text = textRange(state, int);
    return text && text.to > text.from ? { changes: text } : type(state, int);
  },
  type,
  "type again": type,
  "type more": type,
  "type on": type,
};
const allEdits = Object.keys(edits);
// Without widgets between blocks, nor wrappers in others: a list with either is walked whole.
const flatEdits = ["box", "box", "unbox", "join", "paragraph", "delete", "type", "type"];

const manyBlocks = Array.from({ length: 24 }, (_, i) => {
  if (i % 9 == 7) return "<blockquote><p>q</p><p>r</p></blockquote>";
  return i % 11 == 5 ? "<hr>" : `<p>p${i}</p>`;
}).join("");

export const blockWrapperCases = (create: (spec: Wordgard.Spec) => Wordgard) => {
  for (let seed = 1; seed <= 24; seed++)
    it(`draws as afresh through random edits (seed ${seed})`, () => {
      const next = random(seed * 7919);
      const int = (n: number) => Math.min(n - 1, Math.floor(next() * n));
      const wg = mount(create, manyBlocks);
      try {
        for (let step = 0; step < 60; step++) {
          const names = seed % 2 ? allEdits : flatEdits;
          const name = step || !(seed % 2) ? (names[int(names.length)] ?? "type") : "runs";
          wg.dispatch((edits[name] ?? type)(wg.state, int));
          wg.flush();
          // Not plain Wordgard's updated drawing: it leaves equal wrappers that meet apart.
          expect(drawing(wg), `step ${step}, ${name}`).toEqual(afresh(create, wg));
        }
      } finally {
        wg.dom.parentElement?.remove();
      }
    });

  // The block before the first unchanged one can take its wrappers from the change.
  const meeting: Record<string, { doc: string; runs?: readonly Run[]; edit: Transaction.Spec }> = {
    "a mark added beside its like": {
      doc: "<p>a</p><p>b</p><p>c</p>",
      edit: { changes: { from: 0, to: 3, add: Boxed } },
    },
    "a join up to a run equal to the first one's": {
      doc: "<p>aa</p><p>mm</p><p>tt</p><p>c</p>",
      runs: [
        { id: 1, from: 0, to: 4 },
        { id: 1, from: 8, to: 12 },
      ],
      edit: { changes: { from: 2, to: 6 } },
    },
  };
  for (const [name, { doc, runs = [], edit }] of Object.entries(meeting))
    it(`draws as afresh after ${name}, and after typing in the second`, () => {
      const wg = mount(create, doc);
      if (runs.length) wg.dispatch({ effects: setRuns.of(runs) });
      // Laid out once from the mark, so the last layout is an update's.
      else wg.dispatch({ changes: { from: 3, to: 6, add: Boxed } });
      wg.flush();
      expect(wg.contentDOM.querySelectorAll("section, div").length).toBeGreaterThan(0);
      wg.dispatch(edit);
      wg.flush();
      expect(drawing(wg)).toEqual(afresh(create, wg));
      const { doc: now } = wg.state;
      wg.dispatch({
        changes: { from: (now.content[0]?.length ?? 0) + 1, insert: [Leaf.text("x")] },
      });
      wg.flush();
      expect(drawing(wg)).toEqual(afresh(create, wg));
      wg.dom.parentElement?.remove();
    });

  it("connects a widget in a wrapper as Wordgard does", () => {
    const run = (create: (spec: Wordgard.Spec) => Wordgard) => {
      const log: string[] = [];
      const Line = Widget.define<string>({
        render: () => document.createElement("hr"),
        connect: () => void log.push("connect"),
        disconnect: () => void log.push("disconnect"),
      });
      const wg = mount(create, "<p>a</p><p>b</p><hr><p>c</p><p>d</p>", [
        Decoration.Tag.shape(HorizontalRule, Line.of("")),
      ]);
      wg.dispatch({
        effects: setRuns.of([
          { id: 0, from: 0, to: 3 },
          { id: 1, from: 3, to: 10 },
          { id: 2, from: 10, to: 13 },
        ]),
      });
      wg.flush();
      const steps: Transaction.Spec["changes"][] = [
        { from: 1, insert: [Leaf.text("x")] },
        // The rule replaced by its like: laid out the same, drawn anew.
        { from: 7, to: 8, insert: [HorizontalRule] },
        { from: 1, insert: [Leaf.text("x")] },
        { from: 6, insert: [Leaf.text("x")] },
        { from: 0, to: wg.state.doc.length + 3, insert: [Paragraph.create([])] },
      ];
      const logs = steps.map((changes) => {
        log.length = 0;
        wg.dispatch({ changes });
        wg.flush();
        return [...log];
      });
      wg.dom.parentElement?.remove();
      return logs;
    };
    const logs = run(create);
    expect(logs).toEqual(run(Wordgard.create));
    expect(logs[0]).toEqual([]);
    expect(logs[1]).not.toEqual([]);
  });

  it("keeps the other wrappers' tiles, elements and blocks when typing in one", () => {
    const wg = mount(create, "<hr>" + "<p>a</p><p>b</p>".repeat(6));
    wg.dispatch({
      effects: setRuns.of([0, 1, 2].map((id) => ({ id, from: id * 12 + 1, to: id * 12 + 13 }))),
    });
    wg.flush();
    const elements = () => [...wg.contentDOM.querySelectorAll("div, p")];
    const tiles = () => docTileOf(wg).children.filter((tile) => tile.isWrapper);
    const before = elements();
    expect(tiles()).toHaveLength(3);
    // Down the runs, then back up: each looks its wrapper up where the last edit moved it.
    for (const [typed, from] of [
      [0, 2],
      [1, 15],
      [2, 28],
      [1, 15],
      [0, 2],
    ] as const) {
      const old = tiles();
      wg.dispatch({ changes: { from, insert: [Leaf.text("x")] } });
      wg.flush();
      expect(elements()).toEqual(before);
      expect(tiles().map((tile, i) => tile == old[i])).toEqual([0, 1, 2].map((i) => i != typed));
    }
    wg.dom.parentElement?.remove();
  });
};
