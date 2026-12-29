// Adapted from react-wordgard's nodeWrapper.browser.test.tsx for Vue: components around a node's
// drawing that render no element, their root a WrappedNode. After each change, Wordgard's next
// flush must find nothing to redraw, and the tiles must be what a fresh build over the same DOM
// gives.
import {
  type Ref,
  computed,
  defineComponent,
  h,
  inject,
  nextTick,
  onMounted,
  provide,
  ref,
} from "vue";
import { Leaf, Node } from "wordgard/doc";
import { Decoration, type Wordgard } from "wordgard/editor";
import { basicSchema, blockquote, horizontalRule } from "wordgard/schema";
import { GardState } from "wordgard/state";
import { Blockquote, HorizontalRule, Paragraph } from "wordgard/types";

import { drawn, flushKeeps, textIn, typeInto } from "../../../../test/editing.js";
import { VueWordgard } from "../VueWordgard.js";
import { DecorationRoot } from "../components/DecorationRoot.js";
import { WrappedNode } from "../components/WrappedNode.js";
import { nodeWrapper, vueNodeWrappers } from "../decorations/VueNodeWrapper.js";
import { createShape } from "../decorations/VueShapeType.js";
import { createWidgetType } from "../decorations/VueWidgetType.js";
import { useWordgard } from "../hooks/useWordgard.js";

// What a wrapper hands the shape below: a lead, as a data attribute on the
// shape's root.
const Lead = Symbol("lead");
const useLead = () => inject<Ref<string | null>>(Lead, ref(null));

type Control = { setLead: (lead: string | null) => Promise<void>; getPos: () => number };
const controls = new Map<Wordgard, Control[]>();
const initial: { lead: string | null } = { lead: "1" };

const LeadWrapper = defineComponent({
  props: ["nodeProps"],
  components: { WrappedNode },
  setup(props) {
    const wg = useWordgard();
    const lead = ref(initial.lead);
    provide(Lead, lead);
    onMounted(() => {
      const control: Control = {
        setLead: async (next) => {
          lead.value = next;
          await nextTick();
        },
        getPos: props.nodeProps.getPos,
      };
      controls.set(wg, [...(controls.get(wg) ?? []), control]);
    });
  },
  template: `<WrappedNode />`,
});

// Adds a letter after the lead of the wrappers around it, to show the order.
const letter = (name: string) =>
  defineComponent({
    props: ["nodeProps"],
    components: { WrappedNode },
    setup() {
      const outer = useLead();
      provide(
        Lead,
        computed(() => `${outer.value ?? ""}${name}`)
      );
    },
    template: `<WrappedNode />`,
  });

// Gives the node it wraps the lead as attributes, which fall through to its
// root element.
const RootLead = defineComponent({
  props: ["nodeProps"],
  components: { WrappedNode },
  setup: () => ({ lead: useLead() }),
  template: `
    <WrappedNode
      :class="lead == null ? undefined : 'led'"
      :style="lead == null ? undefined : { paddingTop: lead + 'px' }"
      :data-lead="lead ?? undefined"
    />`,
});

// Two wrappers giving the same attribute and style property, and one of their own each. Stateful
// components: a functional one passes on only the outer's class, style and listeners.
const sided = (name: string, style: string | { paddingTop: string }) =>
  nodeWrapper(
    Blockquote,
    defineComponent({
      props: ["nodeProps"],
      setup: () => () =>
        h(WrappedNode, { class: name, style, "data-side": name, [`data-${name}`]: "" }),
    })
  );
const A = sided("a", { paddingTop: "1px" });
const B = sided("b", { paddingTop: "2px" });
const { high } = GardState.prec;
const padding: Record<string, string> = { a: "1px", b: "2px" };
const sidedConfig = (wrappers: GardState.Extension, own = "padding-top: 9px") => [
  basicSchema(),
  blockquote(),
  Decoration.Tag.attribute(Blockquote, "style", own),
  wrappers,
];

// The same two components in every row: only the precedence or the order moves.
const clashes = [
  { name: "a higher precedence over the order", wrappers: [A, high(B)], winner: "b" },
  { name: "a higher precedence, first too", wrappers: [high(A), B], winner: "a" },
  { name: "at equal precedence, the first", wrappers: [A, B], winner: "a" },
  { name: "at equal precedence, the first, swapped", wrappers: [B, A], winner: "b" },
];

const Quote = defineComponent({
  props: ["nodeProps"],
  components: { DecorationRoot },
  setup: () => ({ lead: useLead() }),
  template: `<DecorationRoot content :data-lead="lead ?? undefined" />`,
});

const doc = "<p>a</p><blockquote><p>bc</p></blockquote>";
const quoteShape = Decoration.Tag.shape(Blockquote, createShape(Quote));
const config = (extra: GardState.Extension = []) => [
  basicSchema(),
  blockquote(),
  quoteShape,
  extra,
];

const editors: VueWordgard[] = [];
afterEach(() => {
  for (const wg of editors.splice(0)) wg.dom.remove();
  controls.clear();
  initial.lead = "1";
});

const create = (spec: { doc?: string; state?: GardState; config?: GardState.Extension } = {}) => {
  const parent = document.createElement("div");
  document.body.appendChild(parent);
  const wg = spec.state
    ? VueWordgard.create({ state: spec.state, parent })
    : VueWordgard.create({ doc: spec.doc ?? doc, config: spec.config ?? config(), parent });
  wg.flush();
  editors.push(wg);
  return wg;
};

const fresh = (wg: Wordgard) => drawn(create({ state: wg.state }));

const control = (wg: Wordgard, index = 0) => {
  const found = controls.get(wg)?.[index];
  if (!found) throw new Error("No wrapper drawn");
  return found;
};

describe("Node wrappers", () => {
  it("wrap a node's drawing without an element of their own", () => {
    const wg = create({ config: config(nodeWrapper(Blockquote, LeadWrapper)) });
    const plain = create({ config: config() });
    expect(wg.contentDOM.innerHTML).toBe(
      plain.contentDOM.innerHTML.replace("<blockquote>", '<blockquote data-lead="1">')
    );
    expect(drawn(wg)).toEqual(fresh(wg));
  });

  it("re-render on their own, the node's attributes following, with nothing to redraw", async () => {
    const wg = create({ config: config(nodeWrapper(Blockquote, LeadWrapper)) });
    await control(wg).setLead("2");
    expect(wg.contentDOM.querySelector("blockquote")?.getAttribute("data-lead")).toBe("2");
    await Promise.resolve();
    expect(flushKeeps(wg)).toBe(true);
    initial.lead = "2";
    expect(drawn(wg)).toEqual(fresh(wg));
  });

  it("take the user's typing in the node, after re-rendering on their own", async () => {
    const wg = create({ config: config(nodeWrapper(Blockquote, LeadWrapper)) });
    await control(wg).setLead(null);
    typeInto(wg, textIn(wg, "blockquote p"), 1, "x");
    wg.flush();
    expect(wg.state.doc.toString()).toContain("bxc");
    initial.lead = null;
    expect(drawn(wg)).toEqual(fresh(wg));
  });

  it("give the node's position", () => {
    const wg = create({ config: config(nodeWrapper(Blockquote, LeadWrapper)) });
    expect(control(wg).getPos()).toBe(3);
    wg.dispatch({ changes: { from: 0, insert: [Paragraph.create([Leaf.text("new")])] } });
    wg.flush();
    expect(control(wg).getPos()).toBe(8);
  });

  it("nest, the one with the highest precedence outermost", () => {
    const wg = create({
      config: config([
        nodeWrapper(Blockquote, letter("i")),
        GardState.prec.high(nodeWrapper(Blockquote, letter("o"))),
      ]),
    });
    expect(wg.contentDOM.querySelector("blockquote")?.getAttribute("data-lead")).toBe("oi");
  });

  it("wrap a node Wordgard draws, without an element", () => {
    const wg = create({ config: config(nodeWrapper(Paragraph, LeadWrapper)) });
    const plain = create({ config: config() });
    expect(wg.contentDOM.innerHTML).toBe(plain.contentDOM.innerHTML);
    expect(controls.get(wg)?.length).toBe(2);
    expect(drawn(wg)).toEqual(fresh(wg));
  });

  it("give the position of a node a Vue widget draws", () => {
    const Rule = createWidgetType<null>({
      component: defineComponent({
        props: ["value"],
        components: { DecorationRoot },
        template: `<DecorationRoot />`,
      }),
      element: "hr",
    });
    const wg = create({
      doc: "<p>a</p><hr>",
      config: [
        basicSchema(),
        horizontalRule(),
        Decoration.Tag.shape(HorizontalRule, () => Rule.of(null)),
        nodeWrapper(HorizontalRule, LeadWrapper),
      ],
    });
    expect(control(wg).getPos()).toBe(3);
  });

  it("draw again when a compartment changes only them, other nodes keeping their elements", () => {
    const wrappers = GardState.Compartment.define();
    const wg = create({ config: config(wrappers.of([])) });
    const paragraph = wg.contentDOM.querySelector("p");
    wg.dispatch({ effects: wrappers.reconfigure(nodeWrapper(Blockquote, LeadWrapper)) });
    wg.flush();
    expect(wg.contentDOM.querySelector("blockquote")?.getAttribute("data-lead")).toBe("1");
    expect(wg.contentDOM.querySelector("p")).toBe(paragraph);
    expect(drawn(wg)).toEqual(fresh(wg));
    wg.dispatch({ effects: wrappers.reconfigure([]) });
    wg.flush();
    expect(wg.contentDOM.querySelector("blockquote")?.hasAttribute("data-lead")).toBe(false);
    expect(drawn(wg)).toEqual(fresh(wg));
  });

  it("draw an atom again when a compartment gives it a wrapper or takes it away", () => {
    const wrappers = GardState.Compartment.define();
    const wg = create({
      doc: "<p>a</p><hr><p>b</p>",
      config: [basicSchema(), horizontalRule(), wrappers.of([])],
    });
    wg.dispatch({ effects: wrappers.reconfigure(nodeWrapper(HorizontalRule, LeadWrapper)) });
    wg.flush();
    expect(control(wg).getPos()).toBe(3);
    expect(drawn(wg)).toEqual(fresh(wg));
    wg.dispatch({ effects: wrappers.reconfigure([]) });
    wg.flush();
    expect(drawn(wg)).toEqual(fresh(wg));
  });

  it("keep their value when a compartment is given the same wrappers, built again", async () => {
    const wrappers = GardState.Compartment.define();
    const wg = create({ config: config(wrappers.of(nodeWrapper(Blockquote, LeadWrapper))) });
    const quote = wg.contentDOM.querySelector("blockquote");
    const before = wg.state.facet(vueNodeWrappers.reader);
    await control(wg).setLead("2");
    wg.dispatch({ effects: wrappers.reconfigure(nodeWrapper(Blockquote, LeadWrapper)) });
    wg.flush();
    // The same value: no redraw of the whole document.
    expect(wg.state.facet(vueNodeWrappers.reader)).toBe(before);
    expect(wg.contentDOM.querySelector("blockquote")).toBe(quote);
    expect(quote?.getAttribute("data-lead")).toBe("2");
    expect(controls.get(wg)?.length).toBe(1);
  });

  it("wrap every type a function picks, never text", () => {
    const paragraph = Node.Type.get(Paragraph);
    const asked: Node.Type[] = [];
    const wg = create({
      config: config(
        nodeWrapper((type) => {
          asked.push(type);
          return type == paragraph;
        }, LeadWrapper)
      ),
    });
    expect(controls.get(wg)?.length).toBe(2);
    expect(asked).not.toContain(Leaf.Text);
    // Once per type.
    expect(asked.filter((type) => type == paragraph)).toHaveLength(1);
    expect(drawn(wg)).toEqual(fresh(wg));
  });

  it("give a node Wordgard draws their attributes, not the nodes in its content", () => {
    const wg = create({
      config: [
        basicSchema(),
        blockquote(),
        // The first outermost: the lead's provider, then the attributes from it.
        nodeWrapper(Blockquote, LeadWrapper),
        nodeWrapper(Blockquote, RootLead),
        // Wrapped too, without attributes of its own: it takes none of the quote's.
        nodeWrapper(Paragraph, letter("p")),
      ],
    });
    const quote = wg.contentDOM.querySelector("blockquote");
    expect(quote?.getAttribute("data-lead")).toBe("1");
    expect(quote?.className).toBe("led");
    expect(quote?.getAttribute("style")).toBe("padding-top: 1px;");
    expect(wg.contentDOM.querySelector("blockquote p")?.hasAttribute("data-lead")).toBe(false);
    expect(wg.contentDOM.querySelector("blockquote p")?.hasAttribute("class")).toBe(false);
    expect(drawn(wg)).toEqual(fresh(wg));
  });

  // Typing marks every ancestor of the text Dirty: restoring the DOM must
  // leave a drawn node's attributes, which are the framework's.
  it("keep a drawn node's attributes when the browser types in it", () => {
    const wg = create({
      config: [
        basicSchema(),
        blockquote(),
        nodeWrapper(Blockquote, LeadWrapper),
        nodeWrapper(Blockquote, RootLead),
      ],
    });
    typeInto(wg, textIn(wg, "blockquote p"), 1, "x");
    wg.flush();
    expect(wg.state.doc.toString()).toContain("bxc");
    const quote = wg.contentDOM.querySelector("blockquote");
    expect(quote?.getAttribute("data-lead")).toBe("1");
    expect(quote?.className).toBe("led");
    expect(quote?.getAttribute("style")).toBe("padding-top: 1px;");
    expect(drawn(wg)).toEqual(fresh(wg));
  });

  it("change a drawn node's attributes on their own, with nothing to redraw", async () => {
    const wg = create({
      config: [
        basicSchema(),
        blockquote(),
        nodeWrapper(Blockquote, LeadWrapper),
        nodeWrapper(Blockquote, RootLead),
      ],
    });
    const quote = wg.contentDOM.querySelector("blockquote");
    await control(wg).setLead("2");
    expect(quote?.getAttribute("data-lead")).toBe("2");
    await Promise.resolve();
    expect(flushKeeps(wg)).toBe(true);
    await control(wg).setLead(null);
    expect(quote?.hasAttribute("data-lead")).toBe(false);
    // Vue empties a style it drops rather than removing the attribute.
    expect(quote?.getAttribute("style") ?? "").toBe("");
    await Promise.resolve();
    expect(flushKeeps(wg)).toBe(true);
    expect(wg.contentDOM.querySelector("blockquote")).toBe(quote);
    initial.lead = null;
    // But for that empty style, as a fresh build draws it.
    const now = drawn(wg);
    expect({ ...now, html: now.html.replace(' style=""', "") }).toEqual(fresh(wg));
  });

  it.each(clashes)("clash on a drawn node, the outer winning: $name", ({ wrappers, winner }) => {
    const wg = create({ config: sidedConfig(wrappers) });
    const quote = wg.contentDOM.querySelector("blockquote");
    expect(quote?.getAttribute("data-side")).toBe(winner);
    expect(quote?.style.paddingTop).toBe(padding[winner]);
    // What doesn't clash is still combined.
    expect(quote?.hasAttribute("data-a")).toBe(true);
    expect(quote?.hasAttribute("data-b")).toBe(true);
    expect([...(quote?.classList ?? [])].sort()).toEqual(["a", "b"]);
    expect(drawn(wg)).toEqual(fresh(wg));
  });

  // A documented limit of Vue's fallthrough: `padding-top` and `paddingTop` are two keys, set in
  // the order they first came, so the outer's loses where the node's own style has its spelling.
  // Fails if a Vue update lifts it.
  it.each([
    { own: "padding-top: 9px", shown: "2px" },
    { own: "margin-left: 9px", shown: "1px" },
  ])("clash on a style spelled two ways, over the node's own $own", ({ own, shown }) => {
    const wrappers = [sided("a", "padding-top: 1px"), sided("b", { paddingTop: "2px" })];
    const wg = create({ config: sidedConfig(wrappers, own) });
    const quote = wg.contentDOM.querySelector("blockquote");
    expect(quote?.getAttribute("data-side")).toBe("a");
    expect(quote?.style.paddingTop).toBe(shown);
  });

  it("keep a drawn node's own class and style when they drop theirs", async () => {
    const styled = [
      basicSchema(),
      blockquote(),
      Decoration.Tag.attribute(Blockquote, "style", "margin-left: 2px"),
      Decoration.Tag.attribute(Blockquote, "class", "own"),
      nodeWrapper(Blockquote, LeadWrapper),
      nodeWrapper(Blockquote, RootLead),
    ];
    for (const lead of ["1", null]) {
      initial.lead = lead;
      const wg = create({ config: styled });
      const quote = wg.contentDOM.querySelector("blockquote");
      await control(wg).setLead("2");
      expect(quote?.style.paddingTop).toBe("2px");
      expect(quote?.style.marginLeft).toBe("2px");
      expect(quote?.className).toBe("own led");
      await control(wg).setLead(null);
      expect(quote?.style.paddingTop).toBe("");
      expect(quote?.style.marginLeft).toBe("2px");
      expect(quote?.className).toBe("own");
      expect(wg.contentDOM.querySelector("blockquote")).toBe(quote);
    }
  });

  it("refuse text", () => {
    expect(() => nodeWrapper(Leaf.Text, LeadWrapper)).toThrow("can't wrap text");
  });

  it("draw every node again when a reconfiguration adds or drops them", () => {
    const wg = create();
    expect(wg.contentDOM.querySelector("blockquote")?.hasAttribute("data-lead")).toBe(false);
    wg.dispatch({
      effects: GardState.reconfigure.of(config(nodeWrapper(Blockquote, LeadWrapper))),
    });
    wg.flush();
    expect(wg.contentDOM.querySelector("blockquote")?.getAttribute("data-lead")).toBe("1");
    expect(drawn(wg)).toEqual(fresh(wg));
    wg.dispatch({ effects: GardState.reconfigure.of(config()) });
    wg.flush();
    expect(wg.contentDOM.querySelector("blockquote")?.hasAttribute("data-lead")).toBe(false);
    expect(drawn(wg)).toEqual(fresh(wg));
  });
});
