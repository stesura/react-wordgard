// Named after react-prosemirror's iterDeco, rewritten for Wordgard: lays out a plot's content from
// DecoIterator, as Wordgard's ContentUpdate.build does. A plot that kept its identity outside the
// redrawn ranges keeps its previous layout.
import { Elt, Leaf, Mark, type Node, type Plot } from "wordgard/doc";
import { type Decoration, Widget } from "wordgard/editor";

import { isKept, pointMapper, samePlace, unchangedEnds } from "../changes.js";
import type { CompositionView } from "../composition.js";
import type { RenderStore } from "../renderStore.js";
import { createNodeKey } from "../reactKeys.js";
import type { DecoElt } from "../wordgardInternals.js";
import type { Words } from "../words.js";
import {
  type ChildView,
  type NodeView,
  type WidgetChildView,
  type WrapperChildView,
  type WrapperView,
  sameMark,
  wrapperBase,
  wrapperView,
  wrapsNodes,
} from "./childViews.js";
import {
  type DecoIterator,
  type DecoWalker,
  type WrapperSource,
  renderWrapper,
  spanningOf,
} from "./DecoIterator.js";
import { keepSame } from "./sameViews.js";
import { isComponentWidget } from "./widgetType.js";
import { isComponentWrapper } from "./wrapperType.js";

const isPoint = (view: ChildView | undefined) => view?.type == "buffer" || view?.type == "widget";

// The key of a wrapper or text run starting where the walk is (spanKeys), by
// its base ("text", or wrapperBase) and its element; `key` when it has one.
type SpanKey = (base: string, elt: DecoElt | null, key?: string) => string;

// A spanning wrapper continues the previous sibling when it draws the same
// element, taking in the points between them (ContentUpdate.enterSpanning).
const openWrapper = (views: ChildView[], view: WrapperView, spanKey: SpanKey) => {
  const { elt, spanning, mark } = view;
  let i = views.length - 1;
  while (isPoint(views[i])) i--;
  const prev = views[i];
  if (
    spanning &&
    prev?.type == "wrapper" &&
    prev.spanning &&
    prev.elt.eq(elt) &&
    sameMark(prev.mark, mark)
  ) {
    prev.children.push(...views.splice(i + 1));
    return prev;
  }
  const wrapper: WrapperChildView = {
    type: "wrapper",
    elt,
    spanning,
    children: [],
    key: spanKey(wrapperBase(view), elt, view.key),
  };
  if (mark) wrapper.mark = mark;
  views.push(wrapper);
  return wrapper;
};

// Adjacent text in the same wrapper is one text node (ContentUpdate.addText).
const addText = (views: ChildView[], text: string, spanKey: SpanKey) => {
  const last = views.at(-1);
  if (last?.type == "text") last.text += text;
  else views.push({ type: "text", text, key: spanKey("text", null) });
};

// An element saying it takes no room on the line (a comment's boundary, a bookmark's).
const ZERO_WIDTH = "data-zero-width";

const isZeroWidth = ({ attrs }: DecoElt) =>
  attrs.some((name, i) => i % 2 == 0 && name == ZERO_WIDTH);

// ensureHackNode: a textblock or inline plot needs a trailing <br> when it ends,
// looking inside wrappers and past widgets out of the flow and leaves of no
// width, in nothing or in a <br>. Undefined when `views` holds nothing to decide
// on. Unlike Wordgard, a widget rendering a <br> counts as content: its DOM
// doesn't exist yet.
const needsTrailingHack = (views: readonly ChildView[]): boolean | undefined => {
  for (let i = views.length - 1; i >= 0; i--) {
    const view = views[i];
    if (!view) continue;
    if (view.type == "wrapper") {
      const found = needsTrailingHack(view.children);
      if (found !== undefined) return found;
    } else if (view.type == "widget") {
      if (view.widget.type.inFlow) return false;
    } else if (view.type == "node") {
      const { shape, children } = view;
      if (!(shape instanceof Elt)) {
        if (shape.type.inFlow) return false;
        continue;
      }
      if (!children) {
        if (isZeroWidth(shape)) continue;
        return shape.tagName.toLowerCase() == "br";
      }
      // Structure around a plot's content is skipped, so the plot decides only
      // when the hole is a direct child (its content, an inline plot's, ends in
      // a buffer); otherwise the scan goes on before it.
      if (shape.children.includes(0)) {
        const found = needsTrailingHack(children);
        if (found !== undefined) return found;
      }
    } else {
      return false;
    }
  }
  return undefined;
};

export type LayoutContext = {
  deco: DecoIterator;
  store: RenderStore;
  // The ranges this update redraws, as change sections, or null for all.
  changes: readonly number[] | null;
  // Each plot's content as last laid out, and where it started.
  layouts: WeakMap<Plot, Layout>;
  // Plots last drawn as atoms (a point shape without a hole): their layouts
  // and those inside them weren't kept up to date. Since 0.7.0, Wordgard's
  // changes no longer redraw the whole plot when its atomicity changes.
  atoms: WeakSet<Plot>;
  composition: CompositionView | null;
  // Plots down to the composition, now or in the last layout: laid out again.
  composing: ReadonlySet<Plot>;
  // The plot each plot that changed identity replaces (mapKeys).
  replaced: WeakMap<Plot, Plot>;
  // This pass: a layout it already wrote is another occurrence's of the same
  // plot object, not this one's from the last update.
  pass: object;
  words: Words;
};

// `offset` is where the plot's content starts in its parent's content (the
// doc's is 0), so the layouts inside a kept one stay right as it moves. `flat`
// when each child is a node view of its own, in order, alone or in a wrapper
// holding only such views, and nothing else: its unchanged ends can then be
// kept as they are.
export type Layout = {
  offset: number;
  // The layout pass that wrote it last (LayoutContext.pass).
  pass: object;
  readonly views: readonly ChildView[];
  readonly flat: boolean;
  readonly spans: readonly Span[];
};

// A wrapper or text run laid out, at any depth of a plot's content: its key,
// and where it started, from the content's start.
type Span = {
  readonly offset: number;
  readonly base: string;
  readonly elt: DecoElt | null;
  readonly key: string;
};

const noSpans: readonly Span[] = [];

// What an update keeps of a flat layout: so many children at both ends, and the
// views that draw them.
type KeptEnds = {
  readonly head: number;
  readonly tail: number;
  readonly headViews: number;
  readonly tailViews: number;
};

const noEnds: KeptEnds = { head: 0, tail: 0, headViews: 0, tailViews: 0 };

// How many children a view of a flat layout draws.
const childCount = (view: ChildView) => (view.type == "wrapper" ? view.children.length : 1);

// The views that draw a flat layout's first `head` children and last `tail`,
// whole. A wrapper first in the tail is laid out again: the child before it may
// start in the changes, in a new wrapper equal to it, which then takes it in
// (openWrapper). The child after the head starts before them, in the wrappers
// it had.
const keptEnds = (
  views: readonly ChildView[],
  { head, tail }: { head: number; tail: number }
): KeptEnds => {
  const whole = (limit: number, viewAt: (i: number) => ChildView | undefined) => {
    let count = 0;
    let children = 0;
    for (let view = viewAt(0); view; view = viewAt(++count)) {
      const next = children + childCount(view);
      if (next > limit) break;
      children = next;
    }
    return { count, children };
  };
  const first = whole(head, (i) => views[i]);
  const last = whole(tail, (i) => views[views.length - 1 - i]);
  const beside = last.count ? views[views.length - last.count] : undefined;
  const redone = beside?.type == "wrapper" ? beside : null;
  return {
    head: first.children,
    tail: last.children - (redone ? childCount(redone) : 0),
    headViews: first.count,
    tailViews: last.count - (redone ? 1 : 0),
  };
};

// Whether views laid out with a flat layout's `ends` kept are flat.
const isFlat = (plot: Plot, views: readonly ChildView[], ends: KeptEnds) => {
  if (plot.isTextblock || plot.isInline) return false;
  let count = ends.head + ends.tail;
  for (const view of views.slice(ends.headViews, views.length - ends.tailViews)) {
    if (view.type != "node" && !wrapsNodes(view)) return false;
    count += childCount(view);
  }
  return count == plot.content.length;
};

// The spans of a flat layout's kept ends, up to `head` and from `tail` (offsets
// in the old content), the last ones moved by `delta`.
const keptSpans = (spans: readonly Span[], head: number, tail: number, delta: number) => {
  const kept: Span[] = [];
  for (const span of spans)
    if (span.offset < head) kept.push(span);
    else if (span.offset >= tail)
      kept.push(delta ? { ...span, offset: span.offset + delta } : span);
  return kept;
};

// Where a plot's parent's content starts, now and in the old document (null
// when the parent is new), and whether to lay the plot out `fresh`: without its
// old layouts, and what it holds.
type Nesting = {
  readonly start: number;
  readonly oldStart: number | null;
  readonly fresh: boolean;
};

// The keys of a plot's React point widgets, by position. Each keeps the key of
// an old one its position maps to, as Wordgard keeps an old widget there
// (TilePointer.matchingWidget): an equal one on the same side, else one of the
// same type, which React re-renders in place.
const pointKeys = (context: LayoutContext, old: Layout | undefined, oldStart: number | null) => {
  const byPos = new Map<number, WidgetChildView[]>();
  if (old && oldStart !== null && context.changes) {
    const map = pointMapper(context.changes);
    const collect = (views: readonly ChildView[]) => {
      for (const view of views) {
        if (view.type == "wrapper") collect(view.children);
        else if (view.type == "widget" && view.offset !== undefined)
          for (const pos of map(oldStart + view.offset)) {
            const found = byPos.get(pos);
            if (found) found.push(view);
            else byPos.set(pos, [view]);
          }
      }
    };
    collect(old.views);
  }
  const used = new Set<string>();
  return (pos: number, widget: Widget, side: number) => {
    const candidates = (byPos.get(pos) ?? []).filter(
      (view) => Math.sign(view.side) == Math.sign(side) && view.key && !used.has(view.key)
    );
    const found =
      candidates.find((view) => view.widget.eq(widget)) ??
      candidates.find((view) => view.widget.type == widget.type);
    const key = found?.key ?? createNodeKey();
    used.add(key);
    return key;
  };
};

// An old layout's spans, by where their starts went.
const spansByPos = (context: LayoutContext, old: Layout, oldStart: number) => {
  const byPos = new Map<number, Span[]>();
  if (!old.spans.length || !context.changes) return byPos;
  const map = pointMapper(context.changes);
  for (const span of old.spans)
    for (const at of map(oldStart + span.offset)) {
      const found = byPos.get(at);
      if (found) found.push(span);
      else byPos.set(at, [span]);
    }
  return byPos;
};

// The keys of a plot's wrappers and text runs. Each keeps the key of an old one
// of its base whose start maps to its own, an equal one first, so adding or
// removing one (a highlight splitting a styled run) leaves the others theirs:
// keyed by their order instead, those after it would be remounted, or drawn
// again with their neighbours' content. `reserved`: the keys a composition
// keeps, which nothing else may take.
const spanKeys = (
  context: LayoutContext,
  { old, oldStart, start }: { old: Layout | undefined; oldStart: number | null; start: number },
  reserved: readonly (string | undefined)[]
) => {
  const used = new Set<string>();
  for (const key of reserved) if (key !== undefined) used.add(key);
  const spans: Span[] = [];
  let byPos: Map<number, Span[]> | null = null;
  const oldAt = (pos: number) => {
    byPos ??= old && oldStart !== null ? spansByPos(context, old, oldStart) : null;
    return byPos?.get(pos);
  };
  const keyAt = (pos: number, base: string, elt: DecoElt | null, given?: string) => {
    let match: Span | undefined;
    for (const span of given === undefined ? (oldAt(pos) ?? noSpans) : noSpans) {
      if (span.base != base || used.has(span.key)) continue;
      if (elt && span.elt?.eq(elt)) {
        match = span;
        break;
      }
      match ??= span;
    }
    const key = given ?? match?.key ?? createNodeKey();
    used.add(key);
    spans.push({ offset: pos - start, base, elt, key });
    return key;
  };
  const rekey = (from: string, to: string) => {
    const i = spans.findIndex((span) => span.key == from);
    const span = spans[i];
    if (span) spans[i] = { ...span, key: to };
    return to;
  };
  return { keyAt, rekey, spans };
};

const sources = (wrappers: readonly WrapperSource[]): WrapperView[] =>
  wrappers.map((src) =>
    wrapperView(renderWrapper(src), spanningOf(src), src instanceof Mark ? src : undefined)
  );

// Whether a layout that started at `oldStart` is this place's, at `start`: a
// plot object can appear more than once.
const fromHere = (changes: readonly number[], oldStart: number | null, start: number) =>
  oldStart !== null && samePlace(changes, oldStart, start);

const sizeOf = (nodes: readonly Node[], from: number, to: number) => {
  let size = 0;
  for (let i = from; i < to; i++) size += nodes[i]?.length ?? 0;
  return size;
};

// The index of each of `content`'s children from `head` to `middle`, by
// where it starts.
const indexByPos = (content: readonly Node[], head: number, middle: number, from: number) => {
  const indexAt = new Map<number, number>();
  for (let index = head, pos = from; index < middle; index++) {
    indexAt.set(pos, index);
    pos += content[index]?.length ?? 0;
  }
  return indexAt;
};

// The innermost wrapper's children, opening `wrappers` at the end of `views`.
const wrapped = (
  views: ChildView[],
  wrappers: readonly WrapperView[],
  spanKey: SpanKey,
  rekey: (from: string, to: string) => string
) => {
  let target = views;
  for (const view of wrappers) {
    const wrapper = openWrapper(target, view, spanKey);
    // Continuing an equal wrapper, it takes the composition's key, which stays
    // its once the composition ends.
    if (view.key && wrapper.key != view.key) wrapper.key = rekey(wrapper.key, view.key);
    target = wrapper.children;
  }
  return target;
};

// A text node's attributes and wrappers become spanning wrappers.
const addTextNode = (
  target: ChildView[],
  text: string,
  shape: Decoration.Shape,
  { words, spanKey }: { words: Words; spanKey: SpanKey }
) => {
  while (shape instanceof Elt) {
    if (isComponentWrapper(shape)) throw new Error(`A ${words.name} wrapper can't wrap text`);
    const elt = Elt.create(shape.tagName, shape.attrs, [0]);
    target = openWrapper(target, { elt, spanning: true }, spanKey).children;
    const [inner] = shape.children;
    if (inner === undefined || inner === 0 || typeof inner == "string")
      throw new Error("Unexpected text shape");
    shape = inner;
  }
  addText(target, text, spanKey);
};

// A walk over a plot's content: what it laid out, and where it is.
type Walk = {
  readonly context: LayoutContext;
  readonly start: number;
  readonly fresh: boolean;
  readonly views: ChildView[];
  // The plots met, laid out once the walk is done.
  readonly plots: { view: NodeView; plot: Plot; pos: number; fresh: boolean }[];
  readonly nodeView: (node: Node, shape: Decoration.Shape, pos: number) => NodeView;
  readonly pointKey: (pos: number, widget: Widget, side: number) => string;
  // The keys of what starts at a position (spanKeys).
  readonly spanKey: (pos: number) => SpanKey;
  readonly rekey: (from: string, to: string) => string;
  // Where the walk is, for point widgets.
  at: number;
};

const layoutWalker = (walk: Walk): DecoWalker => {
  const { context, start, views } = walk;
  return {
    enter: (node, shape, wrappers, pos) => {
      const view = walk.nodeView(node, shape, pos);
      wrapped(views, sources(wrappers), walk.spanKey(pos), walk.rekey).push(view);
      walk.plots.push({ view, plot: node, pos, fresh: walk.fresh || context.atoms.delete(node) });
      walk.at = pos + node.length;
      return false;
    },
    leave: () => {},
    // eslint-disable-next-line max-params -- Wordgard's DecoWalker.node, with the position our copy adds
    node: (node, shape, wrappers, partial, pos) => {
      if (partial !== undefined)
        throw new Error(`${context.words.library} can't render part of ${node.name}`);
      walk.at = pos + node.length;
      if (node.isPlot) context.atoms.add(node);
      // `Leaf.Text.of("")` still makes empty text leaves; React draws nothing for
      // them.
      if (node.is(Leaf.Text) && !node.param) return;
      const spanKey = walk.spanKey(pos);
      const target = wrapped(views, sources(wrappers), spanKey, walk.rekey);
      if (node.is(Leaf.Text))
        addTextNode(target, node.param, shape, { words: context.words, spanKey });
      else target.push(walk.nodeView(node, shape, pos));
    },
    nodePart: (node) => {
      throw new Error(`${context.words.library} can't render part of ${node.name}`);
    },
    widget: (widget, side, point) => {
      if (widget == Widget.img) views.push({ type: "buffer", side: side < 0 ? -1 : 1 });
      else if (point && isComponentWidget(widget)) {
        const key = walk.pointKey(walk.at, widget, side);
        views.push({ type: "widget", widget, side, key, offset: walk.at - start });
      } else views.push({ type: "widget", widget, side });
    },
  };
};

// Walks a plot's content around the composition, laid out as the browser's
// node, or as a buffer for marks the cursor types with.
const walkComposition = (
  walk: Walk,
  walker: DecoWalker,
  composition: CompositionView,
  end: number
) => {
  const { context, start, views } = walk;
  const { layout, rendered } = composition;
  context.deco.walk(start, true, start + layout.from, walker);
  const spanKey = walk.spanKey(start + layout.from);
  const target = wrapped(views, layout.wrappers, spanKey, walk.rekey);
  if (layout.cursor) target.push({ type: "buffer", side: -1 });
  else
    target.push({
      type: "composition",
      // React's text node keeps its key once the composition ends.
      key: rendered ? spanKey("text", null, rendered.key) : "composition",
      rendered: rendered?.text ?? null,
    });
  walk.at = start + layout.to;
  context.deco.walk(start + layout.to, false, end, walker);
};

// The layouts inside a flat plot's kept last children, from `pos`, moved with
// their plots: their offsets are from `start`.
const moveLayouts = (
  context: LayoutContext,
  children: readonly Node[],
  pos: number,
  start: number
) => {
  for (const child of children) {
    const layout = child.isPlot ? context.layouts.get(child) : undefined;
    if (layout) {
      layout.offset = pos + 1 - start;
      layout.pass = context.pass;
    }
    pos += child.length;
  }
};

// A plot's content, from position `start`, for plots whose shape has a hole.
export const iterDeco = (
  context: LayoutContext,
  plot: Plot,
  start: number,
  parent: Nesting = { start: 0, oldStart: 0, fresh: false }
): readonly ChildView[] => {
  const { changes } = context;
  const { fresh } = parent;
  const end = start + plot.contentLength;
  const oldStartOf = (layout: Layout | undefined) =>
    layout && parent.oldStart !== null ? parent.oldStart + layout.offset : null;
  // Kept only from the same place: a plot object can appear more than once.
  const fromLast = (layout: Layout | undefined) =>
    fresh || layout?.pass == context.pass ? undefined : layout;
  const previous = fromLast(context.layouts.get(plot));
  if (
    previous &&
    changes &&
    fromHere(changes, oldStartOf(previous), start) &&
    !context.composing.has(plot) &&
    isKept(changes, start, end)
  ) {
    previous.offset = start - parent.start;
    previous.pass = context.pass;
    return previous.views;
  }
  // The layout this plot replaces, and where it started.
  const oldPlot = context.replaced.get(plot) ?? plot;
  const old = fromLast(context.layouts.get(oldPlot));
  const oldStart = oldStartOf(old);
  const nodeKeys = context.store.keys.get(plot);
  if (!nodeKeys) throw new Error(`No keys for ${plot.name}`);
  const here = !!old && !!changes && fromHere(changes, oldStart, start);
  // A flat plot's unchanged ends keep their views; the walk covers the rest.
  const ends =
    here && old.flat && oldStart !== null && !context.composing.has(plot)
      ? keptEnds(old.views, unchangedEnds(changes, oldPlot, oldStart, plot))
      : noEnds;
  const { head, tail, headViews, tailViews } = ends;
  const { content } = plot;
  const middle = content.length - tail;
  const from = start + sizeOf(content, 0, head);
  const to = end - sizeOf(content, middle, content.length);
  const indexAt = indexByPos(content, head, middle, from);
  let pointKeysAt: ReturnType<typeof pointKeys> | null = null;
  const { composition } = context;
  const composing = composition?.plot == plot ? composition : null;
  const delta = plot.contentLength - oldPlot.contentLength;
  const endSpans =
    old && (head || tail) ? keptSpans(old.spans, from - start, to - start - delta, delta) : noSpans;
  const keys = spanKeys(
    context,
    { old, oldStart, start },
    composing
      ? [...composing.layout.wrappers.map((wrapper) => wrapper.key), composing.rendered?.key]
      : endSpans.map((span) => span.key)
  );
  const walk: Walk = {
    context,
    start,
    fresh,
    views: old && headViews ? old.views.slice(0, headViews) : [],
    plots: [],
    nodeView: (node, shape, pos) => {
      const key = nodeKeys[indexAt.get(pos) ?? -1];
      if (key === undefined) throw new Error(`No key for ${node.name}`);
      return { type: "node", node, key, shape, children: null };
    },
    pointKey: (pos, widget, side) =>
      (pointKeysAt ??= pointKeys(context, old, oldStart))(pos, widget, side),
    spanKey: (pos) => (base, elt, key) => keys.keyAt(pos, base, elt, key),
    rekey: keys.rekey,
    at: start,
  };
  const walker = layoutWalker(walk);
  if (composing) walkComposition(walk, walker, composing, end);
  else context.deco.walk(from, true, to, walker);
  const { views } = walk;
  for (const { view, plot, pos, fresh } of walk.plots)
    view.children = iterDeco(context, plot, pos + 1, { start, oldStart, fresh });
  if (old && tail) {
    views.push(...old.views.slice(old.views.length - tailViews));
    moveLayouts(context, content.slice(middle), to, start);
  }
  if ((plot.isTextblock || plot.isInline) && needsTrailingHack(views) !== false)
    views.push({ type: "trailingHack" });
  // From this place only: two copies of a plot mustn't share view objects.
  const laid =
    old && here
      ? keepSame(context.store, old.views, views, { head: headViews, tail: tailViews })
      : views;
  context.layouts.set(plot, {
    offset: start - parent.start,
    pass: context.pass,
    views: laid,
    flat: isFlat(plot, laid, ends),
    spans: endSpans.length ? [...endSpans, ...keys.spans] : keys.spans,
  });
  return laid;
};
