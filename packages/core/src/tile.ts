// Takes the role of Wordgard's DocTile (src/editor/tile.ts in its repo): the tiles are built over
// the DOM a renderer (React's: ReactDocTile.ts) commits, as react-prosemirror's view descriptions
// are over React's. Native widgets' DOM is placed here, following Wordgard's ContentUpdate
// (`setUneditable` and `ensureBlockSeparators` are copied from it, as of 0.8.0). No framework here:
// the renderer is the seam.
import {
  type Attributes,
  type Node as DocNode,
  Elt,
  Leaf,
  type Mark,
  type Plot,
} from "wordgard/doc";
import { Widget, type Wordgard } from "wordgard/editor";
import type { GardState } from "wordgard/state";

import { attrsToRecord, localTagName } from "./helpers/elt.js";
import { whileCommitting } from "./helpers/posReads.js";
import { stopsEvent } from "./decorations/decorationHandlers.js";
import { editorOf } from "./editorStore.js";
import { type RenderStore, publishCells } from "./renderStore.js";
import { isDrawnRoot, viewRoots } from "./viewRoots.js";
import type { Words } from "./words.js";
import { contentOf, isComponentShape, shapeOfRoot, sortRecords } from "./decorations/shapeType.js";
import { currentRoot, tiledRoot } from "./decorations/replacedRoots.js";
import { attributedWidget, isComponentWidget, widgetRoots } from "./decorations/widgetType.js";
import { isComponentWrapper } from "./decorations/wrapperType.js";
import { markOfTile, markTiles } from "./decorations/markType.js";
import { DecoIterator, getDecoSet } from "./decorations/DecoIterator.js";
import {
  type ChildView,
  type NodeView,
  type WidgetChildView,
  type WrapperChildView,
  wrapsNodes,
} from "./decorations/childViews.js";
import { type Layout, iterDeco } from "./decorations/iterDeco.js";
import { sameNodeView } from "./decorations/sameViews.js";
import { VOID, uneditable } from "./decorations/shapeParts.js";
import { isKept, pointMapper, redrawn } from "./changes.js";
import { type CompositionView, type Rendered, browserElt, compositionView } from "./composition.js";
import { type ReactKeys, addFreshKeys, mapKeys } from "./reactKeys.js";
import {
  type CompositeTile,
  type CompositionInfo,
  type DecoElt,
  type DecoSet,
  DocTile,
  type EltTile,
  type EltTileClass,
  Reused,
  type Tile,
  TileFlag,
  type WidgetTile,
  getTileClasses,
} from "./wordgardInternals.js";

// What draws the document's views into the content element: React's, or
// another framework's. Its components read the node cells and the editor's
// store.
export type Renderer = {
  // Commits `views`, the document of `state`, now, running `publish` (which
  // gives the cells their views and the store the state) in the same commit.
  // Throws RefusedUpdate, having taken back what it was given, when it can't
  // commit now (React inside its own render or commit).
  readonly commit: (state: GardState, views: readonly ChildView[], publish: () => void) => void;
  // Runs `change` and commits at once what components draw from it.
  readonly batch: (change: () => void) => void;
  // Whether going from `before`'s configuration to `after`'s draws the whole
  // document again (React's node wrappers).
  readonly redrawsAll: (before: GardState, after: GardState) => boolean;
  // How errors name the framework, and their advice.
  readonly words: Words;
};

// A renderer drawing in the app's tree: `prepare` hands it the first layout,
// which the app commits when it mounts the document.
export type HostedRenderer = Renderer & {
  readonly prepare: (state: GardState, views: readonly ChildView[]) => void;
};

// What a renderer gets: the editor, the content element's store, and `failed`
// to report an error a component threw drawing the document, which the
// renderer then no longer shows.
export type RendererContext = {
  readonly wg: Wordgard;
  readonly store: RenderStore;
  readonly failed: (thrown: unknown) => void;
};

export type RendererFactory<R extends Renderer> = (dom: Element, context: RendererContext) => R;

type Laid = { state: GardState; decoSet: DecoSet; views: readonly ChildView[] };

// An error a component threw drawing the document, and how many were thrown:
// the next render mounts the document anew. `built` is the count the tiles
// were last built at: behind `count`, the renderer has dropped their DOM.
type Failures = { error: { thrown: unknown } | null; count: number; built: number };

// The class a framework's doc tiles are, which the build makes.
type TileClass = new (
  state: GardState,
  dom: Element,
  cursorWrapper: Mark.Set | null,
  decoSet: DecoSet
) => RenderedDocTile;

// One renderer and render store per content element. Wordgard's tests also
// render into elements of their own, without an editor.
// `last` is what was last rendered (for a hosted editor to mount), `rendered`
// records what the renderer committed into text nodes and wrapper elements,
// `layouts` each plot's content as last laid out, `atoms` the plots last drawn
// as atoms, and `composition` the last render's composition.
type Entry = {
  renderer: Renderer;
  Tile: TileClass;
  last: Laid | null;
  store: RenderStore;
  rendered: Rendered;
  layouts: WeakMap<Plot, Layout>;
  atoms: WeakSet<Plot>;
  composition: CompositionView | null;
  failures: Failures;
};

const roots = new WeakMap<Element, Entry>();

const rootOf = (dom: Element) => {
  const found = roots.get(dom);
  if (!found) throw new Error("No renderer for this element");
  return found;
};

// The layout each node tile was built for, so a node React skipped keeps its
// tiles, and the tile built for each node view.
const tileViews = new WeakMap<Tile, NodeView>();
const viewTiles = new WeakMap<NodeView, Tile>();

// The view the tile of a wrapper holding only nodes was built for.
const wrapperViews = new WeakMap<Tile, WrapperChildView>();

// For tests: the layout a node's tile was built for.
export const nodeViewOf = (tile: Tile) => tileViews.get(tile);

// Plots already checked: they never change.
const renderable = new WeakSet<Plot>();

// Throws for what the renderer can't draw yet, rather than drawing it wrong.
const checkRenderable = (plot: Plot, words: Words) => {
  if (renderable.has(plot)) return;
  for (const node of plot.content) {
    // A checked plot's shape was checked with it.
    if (node.is(Leaf.Text) || (node.isPlot && renderable.has(node))) continue;
    const shape = node.isPlot
      ? node.type.shape.create(node.tag.param)
      : node.type.shape.create(node.param);
    checkShape(node.name, shape, words);
    if (node.isPlot && shape.hasContent) checkRenderable(node, words);
  }
  renderable.add(plot);
};

// React can't draw an empty text node, nor an SVG or MathML element outside
// <svg> or <math>: it takes the namespace from the parent.
const checkShape = (name: string, shape: Elt, words: Words, foreign = false) => {
  const ns = /^(svg|math):(.*)$/.exec(shape.tagName);
  const unsupported = `${words.library} can't render the shape of ${name} yet`;
  if (ns && !foreign && ns[1] != ns[2]) throw new Error(unsupported);
  for (const child of shape.children) {
    if (child === "") throw new Error(unsupported);
    if (child instanceof Elt) checkShape(name, child, words, foreign || !!ns);
  }
};

// DOM the tile builder owns: widgets, which React draws nothing for.
const widgetDOM = new WeakSet<Node>();

// Puts the widget DOM in `order` where it goes, leaving React's nodes where
// React put them: their order is right, and moving a connected node blurs it
// and fires its custom element callbacks. Returns the widget DOM left over.
const placeWidgets = (dom: Element, order: readonly ChildNode[]) => {
  const wanted = new Set(order);
  let at = dom.firstChild;
  for (const node of order) {
    while (at && !wanted.has(at)) at = at.nextSibling;
    if (at == node) at = node.nextSibling;
    else if (widgetDOM.has(node)) dom.insertBefore(node, at);
    // React's node is further on: the widgets before it come later in `order`.
    else at = node.nextSibling;
  }
  return [...dom.childNodes].filter((child) => !wanted.has(child));
};

// Elements that held widget DOM after the last build.
const holdsWidgets = new WeakSet<Element>();

const noChrome: ReadonlySet<Node> = new Set();

// Hands out the children React drew in an element, in order, past widget DOM
// and a React shape's `chrome` beside its content, and collects the order all
// its children must have.
const childCursor = (dom: Element, words: Words, chrome: ReadonlySet<Node> = noChrome) => {
  let last: ChildNode | null = null;
  let widgets = false;
  const order: ChildNode[] = [];
  const trailing: ChildNode[] = [];
  const after = () => (last ? last.nextSibling : dom.firstChild);
  return {
    // Whether `skip` may be used: with widget DOM among the children, which
    // React doesn't draw, the cursor has to walk them to find what goes.
    canSkip: !holdsWidgets.has(dom) && !chrome.size,
    // Takes a node React left where it was, without reading the DOM.
    skip: (node: ChildNode) => {
      last = node;
      order.push(node);
    },
    // Takes the chrome before the content first, so widget DOM placed next goes
    // after it, wherever React put it.
    lead: (nodes: readonly ChildNode[]) => {
      for (const node of nodes) {
        last = node;
        order.push(node);
      }
    },
    next: () => {
      let child = after();
      for (; child && (widgetDOM.has(child) || chrome.has(child)); child = child.nextSibling) {
        if (widgetDOM.has(child)) {
          widgets = true;
        } else {
          last = child;
          order.push(child);
        }
      }
      if (!child) throw new Error(`${words.name}'s DOM is missing a node`);
      last = child;
      order.push(child);
      return child;
    },
    place: (node: ChildNode) => {
      widgets = true;
      order.push(node);
    },
    // Places widget DOM before `ref`, a node already handed out or placed, or
    // last, after any chrome.
    insert: (node: ChildNode, ref: ChildNode | null) => {
      widgets = true;
      if (!ref) {
        trailing.push(node);
        return;
      }
      const at = order.indexOf(ref);
      if (at < 0) throw new Error("Widget DOM placed before a node not handed out");
      order.splice(at, 0, node);
    },
    // Checks React drew no more, puts the widget DOM in place and returns what
    // the element no longer holds.
    done: () => {
      for (let child = after(); child; child = child.nextSibling) {
        if (chrome.has(child)) {
          order.push(child);
          continue;
        }
        if (!widgetDOM.has(child)) throw new Error(`${words.name}'s DOM has extra nodes`);
        widgets = true;
      }
      order.push(...trailing);
      if (!widgets) {
        holdsWidgets.delete(dom);
        return [];
      }
      holdsWidgets.add(dom);
      return placeWidgets(dom, order);
    },
  };
};

type ChildCursor = ReturnType<typeof childCursor>;

const elementOf = (dom: ChildNode, what: string) => {
  if (!(dom instanceof Element)) throw new Error(`Expected an element for ${what}`);
  return dom;
};

type BuildContext = {
  words: Words;
  keys: ReactKeys;
  rendered: Rendered;
  composition: CompositionView | null;
  wg: Wordgard;
  // The update's sections, null when drawing from scratch.
  changes: readonly number[] | null;
  // Tiles of the previous tree used again, as Wordgard's ContentUpdate records
  // them for `Tile.disconnect` (kept nodes only when that tree had widgets),
  // and new widget tiles to connect.
  reused: Map<Tile, number>;
  oldWidgets: boolean;
  toConnect: Tile[];
  // Widget DOM placed in this build, widget DOM elements dropped, and widgets
  // the DOM observer saw changed (not reused, as in Wordgard).
  taken: Set<Node>;
  strays: ChildNode[];
  dirty: ReadonlySet<Node>;
  // Roots of React shapes whose structure changed since the last build.
  changedShapes: ReadonlySet<Element>;
};

// The point widget tiles a plot's content had, native and React, under `old`,
// the tile that held it, by their position in the new document. Built on
// first use.
type WidgetPool = { old: Tile | null; byPos: Map<number, Tile[]> | null };

const widgetPool = (old: Tile | null): WidgetPool => ({ old, byPos: null });

const widgetsAt = (pool: WidgetPool, context: BuildContext, pos: number) => {
  if (!pool.byPos) {
    const byPos = new Map<number, Tile[]>();
    const { old } = pool;
    if (old && context.changes) {
      const map = pointMapper(context.changes);
      const collect = (tile: Tile, start: number) => {
        let pos = start;
        for (const child of tile.children) {
          const { dom } = child;
          if (
            widgetDOM.has(dom) ||
            (dom instanceof Element && widgetRoots.has(dom) && !child.tag)
          ) {
            for (const at of map(pos)) {
              const found = byPos.get(at);
              if (found) found.push(child);
              else byPos.set(at, [child]);
            }
          } else if (!child.tag && !child.isNodeInner) {
            collect(child, pos);
          }
          pos += child.length;
        }
      };
      collect(old, old.posAtStart);
    }
    pool.byPos = byPos;
  }
  return pool.byPos.get(pos) ?? [];
};

// The first widget tile among `tiles`, not used yet, that `match` accepts.
const findWidget = (
  tiles: readonly Tile[],
  context: BuildContext,
  match: (tile: WidgetTile) => boolean
) => {
  const { WidgetTile } = getTileClasses();
  for (const tile of tiles)
    if (tile instanceof WidgetTile && !context.taken.has(tile.dom) && match(tile)) return tile;
  return null;
};

// Records a widget tile's DOM as placed at the cursor, to connect when `fresh`.
const placeWidget = (tile: Tile, cursor: ChildCursor, context: BuildContext, fresh: boolean) => {
  widgetDOM.add(tile.dom);
  context.taken.add(tile.dom);
  cursor.place(tile.dom);
  if (fresh) context.toConnect.push(tile);
  return synced(tile);
};

// Wordgard's setUneditable. It wraps a text node in a <span> it makes
// uneditable and its sync then takes the text back out of, so text is left as
// it is here, but uneditable.
// Returns whether the DOM is uneditable.
const setUneditable = (dom: Element | Text) => {
  if (dom instanceof Text) return true;
  if (!(dom instanceof HTMLElement)) return false;
  const cur = dom.contentEditable;
  if (cur == "false") return true;
  if (cur != "inherit" || VOID.test(dom.nodeName)) return false;
  dom.contentEditable = "false";
  return true;
};

// The flag a widget's tile gets for its DOM, in editable content.
const uneditableFlag = (widget: Widget, dom: Element | Text) =>
  !widget.type.editable && setUneditable(dom) ? TileFlag.Uneditable : 0;

// What React draws besides Wordgard's structure: uneditable, as setUneditable
// makes a widget.
const madeUneditable = new WeakSet<Element>();

const makeUneditable = (dom: Element) => {
  if (!(dom instanceof HTMLElement) || dom.contentEditable != "inherit" || VOID.test(dom.nodeName))
    return;
  dom.contentEditable = "false";
  madeUneditable.add(dom);
};

// A chrome element that became structure (a component moving its content into
// it) is editable again.
const makeEditable = (dom: Element) => {
  if (madeUneditable.delete(dom)) dom.removeAttribute("contenteditable");
};

// Wordgard's ensureBlockSeparators: an `<img class="wg-blockBuffer">` beside an
// uneditable block at the start or end of a block plot's content, and between
// two, so Chrome and Safari keep editing with the cursor there. One already
// beside the block is used again.
const addBlockSeparators = (tile: CompositeTile, cursor: ChildCursor, context: BuildContext) => {
  const { WidgetTile } = getTileClasses();
  const reusable = (node: ChildNode | null) =>
    node instanceof Element &&
    widgetDOM.has(node) &&
    !context.taken.has(node) &&
    node.wgTile instanceof WidgetTile &&
    node.wgTile.widget == Widget.blockImg
      ? node
      : null;
  const { children } = tile;
  for (let i = 0, prev: Tile | null = null; ; i++) {
    const next = i < children.length ? children[i] : null;
    if (next?.isNodeInner) continue;
    if (!next && !prev) break;
    if (
      (!next || (next.flags & TileFlag.Uneditable && !(next.flags & TileFlag.PointBefore))) &&
      (!prev || (prev.flags & TileFlag.Uneditable && !(prev.flags & TileFlag.PointAfter)))
    ) {
      const ref = next ? next.dom : null;
      const dom =
        reusable(ref ? ref.previousSibling : tile.dom.lastChild) ??
        Widget.blockImg.render(context.wg);
      const flags = TileFlag.Point | TileFlag.PointAfter;
      tile.putChild(synced(new WidgetTile(Widget.blockImg, null, flags, dom)), i++);
      widgetDOM.add(dom);
      context.taken.add(dom);
      cursor.insert(dom, ref);
    }
    if (!next) break;
    prev = next;
  }
};

const pointSide = (side: number) =>
  side < 0 ? TileFlag.PointBefore : side > 0 ? TileFlag.PointAfter : 0;

// A React widget's tile, over the root element its component forwarded its ref
// to. The tile there before is kept whole where `keep` says Wordgard would keep
// it; otherwise it's disconnected and the new one connected, over the same DOM
// when React re-rendered the component in place.
const reactWidgetTile = (
  dom: ChildNode,
  context: BuildContext,
  keep: (old: WidgetTile) => boolean,
  create: (dom: Element) => WidgetTile
): Tile => {
  if (!(dom instanceof Element) || !widgetRoots.has(dom)) {
    const { name, widgetRoot } = context.words;
    throw new Error(`A ${name} widget's component must ${widgetRoot}`);
  }
  const { WidgetTile } = getTileClasses();
  const old = dom.wgTile;
  context.taken.add(dom);
  if (old instanceof WidgetTile && keep(old)) {
    context.reused.set(old, Reused.Full);
    return old;
  }
  if (old) context.reused.set(old, Reused.DOM);
  const tile = create(dom);
  context.toConnect.push(tile);
  return synced(tile);
};

// What `sync()` computes for tiles whose length follows their children.
const childrenLength = (tile: CompositeTile) =>
  tile.children.reduce((sum, ch) => sum + ch.length, tile.boundary * 2);

// Where addChildTiles is: the plot whose content it builds, from `pos`, and
// `kept` when React kept the element it's drawn in.
type ChildPlace = {
  readonly plot: Plot;
  readonly cursor: ChildCursor;
  readonly context: BuildContext;
  readonly pool: WidgetPool;
  readonly kept: boolean;
  pos: number;
};

// A point widget's tile. TilePointer.matchingWidget: an equal point widget on
// the same side, unchanged in the DOM, is kept whole. A React widget's old tile
// is the one over the element React kept, if its old place maps here: not
// inside a node moved here.
const pointWidgetTile = (
  view: WidgetChildView,
  { cursor, context, pool, pos }: ChildPlace
): Tile => {
  const { WidgetTile } = getTileClasses();
  const { widget } = view;
  const side = pointSide(view.side);
  const matching = (tile: WidgetTile) =>
    !tile.tag &&
    !tile.isNodeInner &&
    (tile.flags & (TileFlag.PointBefore | TileFlag.PointAfter)) == side &&
    !context.dirty.has(tile.dom) &&
    tile.widget.eq(widget);
  if (isComponentWidget(widget)) {
    const keep = (tile: WidgetTile) =>
      matching(tile) && widgetsAt(pool, context, pos).includes(tile);
    return reactWidgetTile(
      cursor.next(),
      context,
      keep,
      (dom) =>
        new WidgetTile(widget, null, TileFlag.Point | side | uneditableFlag(widget, dom), dom)
    );
  }
  const old = findWidget(widgetsAt(pool, context, pos), context, matching);
  if (old) {
    context.reused.set(old, Reused.Full);
    return placeWidget(old, cursor, context, false);
  }
  const dom = widget.render(context.wg);
  const flags = TileFlag.Point | side | uneditableFlag(widget, dom);
  return placeWidget(new WidgetTile(widget, null, flags, dom), cursor, context, true);
};

// A node drawn as a widget (buildNodeShape): kept whole where React would skip
// it, else drawn with an equal widget's DOM and connected anew.
const widgetNodeTile = (
  view: NodeView,
  shape: Widget,
  { cursor, context, pool, pos }: ChildPlace
): Tile => {
  const { WidgetTile } = getTileClasses();
  const { node } = view;
  const tag = node.isPlot ? node.tag : node;
  if (isComponentWidget(shape)) {
    const keep = (old: WidgetTile) => {
      const oldView = tileViews.get(old);
      return !!oldView && sameNodeView(oldView, view) && !redrawn(context.changes, pos);
    };
    const tile = reactWidgetTile(
      cursor.next(),
      context,
      keep,
      (dom) =>
        new WidgetTile(shape, tag, TileFlag.Atom | uneditableFlag(shape, dom), dom, node.length)
    );
    tileViews.set(tile, view);
    return tile;
  }
  const old = findWidget(
    widgetsAt(pool, context, pos),
    context,
    (tile) => !!tile.tag && tile.widget.eq(shape)
  );
  const oldView = old && tileViews.get(old);
  if (old && oldView && sameNodeView(oldView, view) && !redrawn(context.changes, pos)) {
    context.reused.set(old, Reused.Full);
    return placeWidget(old, cursor, context, false);
  }
  if (old) context.reused.set(old, Reused.DOM);
  const dom = old ? old.dom : shape.render(context.wg);
  const flags = TileFlag.Atom | uneditableFlag(shape, dom);
  const tile = new WidgetTile(shape, tag, flags, dom, node.length);
  tileViews.set(tile, view);
  return placeWidget(tile, cursor, context, true);
};

// A node drawn as an element, over `dom`. `same`: its tile, when React skipped
// it (DefaultNodeView's memo).
const eltNodeTile = (
  view: NodeView,
  dom: ChildNode,
  same: Tile | undefined,
  { context, pos }: ChildPlace
): Tile => {
  const { node, shape, children } = view;
  // React skipped a node whose layout is the same (DefaultNodeView's memo),
  // and `restore` already undid any edit the browser made in it, so its DOM,
  // and the tiles over it, are as they were.
  const old = same ?? dom.wgTile;
  const oldView = old && tileViews.get(old);
  if (old && oldView && sameNodeView(oldView, view) && !holdsChanged(old, context)) {
    // An atom's tile holds its shape's widgets: reconnected where redrawn.
    if (context.oldWidgets) {
      if (!children && redrawn(context.changes, pos)) context.toConnect.push(old);
      else context.reused.set(old, Reused.Full);
    }
    viewTiles.set(view, old);
    return old;
  }
  if (!(shape instanceof Elt)) throw new Error("Expected an element shape");
  const tag = node.isPlot ? node.tag : node;
  // Wordgard rebuilds a node's shape only where the node itself is
  // redrawn, not just its content: the widgets in a kept shape stay whole.
  const oldTag = oldView && (oldView.node.isPlot ? oldView.node.tag : oldView.node);
  const keepShape =
    !!oldTag?.eq(tag) && !!oldView?.shape.eq(shape) && !redrawn(context.changes, pos);
  const contentStart = pos + 1;
  const fill = (tile: CompositeTile, content: ChildCursor, pool: WidgetPool) => {
    // The element at the hole had a tile: React kept it.
    const kept = !!context.changes && !!pool.old;
    if (node.isPlot && children)
      addChildTiles(tile, children, {
        plot: node,
        cursor: content,
        context,
        pool,
        pos: contentStart,
        kept,
      });
  };
  const tile = shapeTile(shape, { tag, length: node.length }, elementOf(dom, node.name), {
    inEditable: true,
    container: isContainer(node),
    blocks: holdsBlocks(node),
    afterContent: 0,
    keepShape,
    fill,
    context,
  });
  tileViews.set(tile, view);
  viewTiles.set(view, tile);
  return tile;
};

// A wrapper's tiles: a React mark's, or an element around its content.
const wrapperTile = (
  view: WrapperChildView,
  dom: ChildNode,
  { plot, context, pool, pos, kept }: ChildPlace
): Tile => {
  const flags = TileFlag.Wrapper | (view.spanning ? TileFlag.Spanning : 0);
  const element = elementOf(dom, "a wrapper");
  context.rendered.wrappers.set(element, view.key);
  // Holding only nodes, laid out before and outside what the update redraws:
  // everything in it is as it was, widgets included.
  const old = element.wgTile;
  if (
    old &&
    wrapperViews.get(old) == view &&
    isKept(context.changes, pos, pos + old.length) &&
    !holdsChanged(old, context)
  ) {
    if (context.oldWidgets) context.reused.set(old, Reused.Full);
    return old;
  }
  const wrapperKept = kept && !!element.wgTile;
  const fill = (tile: CompositeTile, content: ChildCursor, contentKept: boolean) => {
    addChildTiles(tile, view.children, {
      plot,
      cursor: content,
      context,
      pool,
      pos,
      kept: contentKept,
    });
    if (holdsBlocks(plot)) addBlockSeparators(tile, content, context);
  };
  if (view.mark) {
    const tile = reactMarkTile(view, view.mark, element, {
      flags,
      context,
      fill,
      kept: wrapperKept,
    });
    markViews.set(tile, { view, plot });
    return tile;
  }
  const tile = getTileClasses().EltTile.of(view.elt, null, flags, 0, element);
  const content = childCursor(element, context.words);
  fill(tile, content, wrapperKept);
  finish(content, context);
  tile.length = childrenLength(tile);
  if (wrapsNodes(view)) wrapperViews.set(tile, view);
  return synced(tile);
};

// Mirrors what Wordgard's ContentUpdate builds for the same content, from
// `start.pos`, over the DOM React committed for it, and puts widget DOM,
// which React doesn't draw, in place. `kept` when React kept the element the
// views are drawn in, in an update: its children are then as React left them.
const addChildTiles = (parent: CompositeTile, views: readonly ChildView[], start: ChildPlace) => {
  const place: ChildPlace = { ...start };
  const { context } = place;
  const add = (tile: Tile) => {
    parent.addChild(tile);
    place.pos += tile.length;
  };
  for (const view of views) {
    if (view.type == "composition" && !context.composition?.node) continue;
    if (view.type == "widget") {
      add(pointWidgetTile(view, place));
      continue;
    }
    if (view.type == "node" && !(view.shape instanceof Elt)) {
      add(widgetNodeTile(view, view.shape, place));
      continue;
    }
    add(drawnViewTile(view, parent, place));
  }
};

// In a kept element, a view laid out before, the same object, is one React
// skipped (DefaultNodeView's memo): its DOM and tile are as they were. Not
// when React drew it anew, its old DOM gone: the document after an error, a
// node whose wrappers changed, content its shape moved.
const skippedTile = (view: ChildView, parent: CompositeTile, { kept, cursor }: ChildPlace) => {
  const known = kept && cursor.canSkip && view.type == "node" ? viewTiles.get(view) : undefined;
  return known?.dom.parentNode == parent.dom ? known : undefined;
};

// The tile of a view React drew, over the cursor's next node in `parent`.
const drawnViewTile = (
  view: Exclude<ChildView, WidgetChildView>,
  parent: CompositeTile,
  place: ChildPlace
): Tile => {
  const { TextTile, WidgetTile } = getTileClasses();
  const { context, cursor } = place;
  const same = skippedTile(view, parent, place);
  const dom = same ? same.dom : cursor.next();
  if (same) cursor.skip(same.dom);
  switch (view.type) {
    case "text":
      if (!(dom instanceof Text)) throw new Error("Expected a text node");
      context.rendered.texts.set(dom, { key: view.key, text: view.text });
      return synced(new TextTile(view.text, dom));
    case "composition":
      if (!context.composition || dom !== context.composition.node)
        throw new Error("Expected the composition's node");
      return compositionTile(dom, context.composition);
    case "node":
      return eltNodeTile(view, dom, same, place);
    case "wrapper":
      return wrapperTile(view, dom, place);
    case "buffer": {
      const side = view.side < 0 ? TileFlag.PointBefore : TileFlag.PointAfter;
      const element = elementOf(dom, "a buffer");
      return synced(new WidgetTile(Widget.img, null, TileFlag.Point | side, element));
    }
    case "trailingHack": {
      const element = elementOf(dom, "the trailing <br>");
      return synced(new WidgetTile(Widget.br, null, TileFlag.Point | TileFlag.PointAfter, element));
    }
  }
};

// Done with an element: the widget DOM it no longer holds is removed at the end
// of the build, unless used elsewhere.
const finish = (cursor: ChildCursor, context: BuildContext) => {
  context.strays.push(...cursor.done());
};

// A tile for an element the browser put around composed text.
const browserTile = (dom: Element) => getTileClasses().EltTile.of(browserElt(dom), null, 0, 0, dom);

// The composed text's tile, flagged as Wordgard flags it, inside tiles for the
// elements the browser put around it (ContentUpdate.composition).
const compositionTile = (dom: ChildNode, composition: CompositionView): Tile => {
  const { TextTile } = getTileClasses();
  if (dom instanceof Text) return synced(new TextTile(composition.text, dom, TileFlag.Composition));
  const element = elementOf(dom, "the composition");
  const inner = [...element.childNodes].find((child) => child.contains(composition.target));
  if (!inner) throw new Error("Expected the composition's node");
  const tile = browserTile(element);
  tile.addChild(compositionTile(inner, composition));
  tile.length = composition.text.length;
  return synced(tile);
};

type ShapeContext = {
  inEditable: boolean;
  // Whether the plot's content is blocks, beside which a React shape may draw
  // chrome in the content element.
  container: boolean;
  // Whether its content is blocks, for block buffers (ensureHackNodes' test).
  blocks: boolean;
  afterContent: number;
  keepShape: boolean;
  // Adds the plot's content tiles at the hole; `pool` knows what the element
  // there held before.
  fill: (tile: CompositeTile, content: ChildCursor, pool: WidgetPool) => void;
  context: BuildContext;
};

// Wordgard's flags for a shape's element: the node's own (`own`), an atom
// without a hole; structure inside it, a point without one.
const shapeFlags = (hasContent: boolean, own: boolean) =>
  own ? (hasContent ? 0 : TileFlag.Atom) : TileFlag.NodeInner | (hasContent ? 0 : TileFlag.Point);

// What a shape's widgets are built with: `previous`, the tiles its element
// had, `inEditable`, whether they sit in editable content.
type ShapeWidgets = {
  cursor: ChildCursor;
  context: BuildContext;
  previous: readonly Tile[];
  keepShape: boolean;
  inEditable: boolean;
};

// A React widget in a shape: kept in a kept shape.
const componentWidgetTile = (
  widget: Widget,
  flags: number,
  { cursor, context, keepShape, inEditable }: ShapeWidgets
) => {
  const { WidgetTile } = getTileClasses();
  const keep = (old: WidgetTile) => keepShape && old.isNodeInner && old.widget.eq(widget);
  return reactWidgetTile(
    cursor.next(),
    context,
    keep,
    (dom) =>
      new WidgetTile(widget, null, flags | (inEditable ? uneditableFlag(widget, dom) : 0), dom)
  );
};

// A widget in a shape: kept whole in a kept shape, else an equal one's DOM is
// used again (findReusableTile) and connected anew.
const nativeWidgetTile = (
  widget: Widget,
  flags: number,
  { cursor, context, previous, keepShape, inEditable }: ShapeWidgets
) => {
  const old = findWidget(previous, context, (tile) => tile.isNodeInner && tile.widget.eq(widget));
  if (old && keepShape) {
    context.reused.set(old, Reused.Full);
    return placeWidget(old, cursor, context, false);
  }
  if (old) context.reused.set(old, Reused.DOM);
  const dom = old ? old.dom : widget.render(context.wg);
  const { WidgetTile } = getTileClasses();
  const flag = inEditable ? uneditableFlag(widget, dom) : 0;
  return placeWidget(new WidgetTile(widget, null, flags | flag, dom), cursor, context, true);
};

// The node a shape's tile is the node's own tile for, null for structure
// inside its shape.
type OwnNode = { readonly tag: DocNode.Tag; readonly length: number } | null;

// Wordgard's buildNodeShape: the node's own tile (`own`) or a tile for
// structure inside its shape.
const shapeTile = (
  shape: DecoElt,
  own: OwnNode,
  dom: Element,
  shapeContext: ShapeContext
): Tile => {
  if (isComponentShape(shape) || isComponentWrapper(shape))
    return reactShapeTile(shape, own, dom, shapeContext);
  const widget = attributedWidget(shape);
  if (widget) return attributedWidgetTile({ widget, wrapper: shape }, own, dom, shapeContext);
  const tag = own?.tag ?? null;
  const { inEditable, afterContent, keepShape, fill, context } = shapeContext;
  const { EltTile, WidgetTile } = getTileClasses();
  const previous = dom.wgTile ?? null;
  const { shape: elt, inEditable: inner, flag } = uneditable(shape, inEditable);
  const flags = shapeFlags(elt.hasContent, !!tag);
  const tile = EltTile.of(elt, tag, flags | flag | afterContent, own?.length ?? 0, dom);
  const cursor = childCursor(dom, context.words);
  const widgets: ShapeWidgets = {
    cursor,
    context,
    previous: previous?.children ?? [],
    keepShape,
    inEditable: inner,
  };
  let after = 0;
  for (const child of elt.children) {
    const pointFlags = TileFlag.Point | TileFlag.NodeInner | after;
    if (child === 0) {
      tile.flags |= TileFlag.PlotContent;
      fill(tile, cursor, widgetPool(previous));
      after = TileFlag.AfterContent;
    } else if (typeof child == "string") {
      const text = cursor.next();
      if (!(text instanceof Text)) throw new Error("Expected a text node in a shape");
      const widget = Widget.text.of(child);
      const flag = inner ? uneditableFlag(widget, text) : 0;
      tile.addChild(synced(new WidgetTile(widget, null, pointFlags | flag, text)));
    } else if (child instanceof Elt) {
      const inside = { ...shapeContext, inEditable: inner, afterContent: after };
      tile.addChild(shapeTile(child, null, elementOf(cursor.next(), child.tagName), inside));
    } else if (isComponentWidget(child)) {
      tile.addChild(componentWidgetTile(child, pointFlags, widgets));
    } else {
      tile.addChild(nativeWidgetTile(child, pointFlags, widgets));
    }
  }
  if (tile.flags & TileFlag.PlotContent && shapeContext.blocks)
    addBlockSeparators(tile, cursor, context);
  finish(cursor, context);
  if (!(tile.flags & TileFlag.Atom)) tile.length = childrenLength(tile);
  return synced(tile);
};

// A React widget with the attributes Wordgard would wrap it in an element for:
// the view draws the widget alone, its attributes as props.
// Uneditable as Wordgard makes the element it wraps the widget in, not as it
// makes the widget, which that element holds.
const attributedWidgetTile = (
  { widget, wrapper }: { widget: Widget; wrapper: DecoElt },
  own: OwnNode,
  dom: Element,
  { inEditable, afterContent, keepShape, context }: ShapeContext
): Tile => {
  const { WidgetTile } = getTileClasses();
  const tag = own?.tag ?? null;
  const { flag } = uneditable(wrapper, inEditable);
  const flags = (tag ? TileFlag.Atom : TileFlag.Point | TileFlag.NodeInner) | afterContent | flag;
  const keep = (old: WidgetTile) => keepShape && old.widget.eq(widget);
  return reactWidgetTile(
    dom,
    context,
    keep,
    (dom) => new WidgetTile(widget, tag, flags, dom, own?.length ?? 0)
  );
};

// What a React shape's component draws besides the content element and the
// elements around it. Its tiles are uneditable widgets, as a widget inside a
// shape is: Wordgard ignores mutations in them, and positions skip them.
const chrome = Widget.define<null>({
  render: () => {
    throw new Error("The renderer draws a shape's chrome");
  },
  propagateEvent: (event) => !stopsEvent(event),
}).of(null);

// Tiles over a React shape's elements: React's attributes, not the shape's.
const shapeTiles = new WeakSet<Tile>();

// A React decoration's own element (its root, or structure down to its content
// element), whose events Wordgard asks it about as it walks up from their
// target (eventBelongsToEditor): useStopEvent decides for those targeting the
// element itself, as a widget's propagateEvent does for chrome. Not for the
// content element, whose events are the content's.
let ownTileClass: EltTileClass | null = null;

const ownTile = (
  elt: DecoElt,
  tag: DocNode.Tag | null,
  flags: number,
  length: number,
  dom: Element
  // eslint-disable-next-line max-params -- the parameters of EltTile's constructor, which it calls
): EltTile => {
  ownTileClass ??= class extends getTileClasses().EltTile {
    ignoreEvent(event: Event) {
      return event.target == this.dom && stopsEvent(event);
    }
  };
  // EltTile.of's flags, as it can't make a subclass.
  if (elt.hasContent) {
    flags |= TileFlag.HasContent;
    const hole = elt.children.indexOf(0);
    if (hole > -1 && hole < elt.children.length - 1) flags |= TileFlag.ContentNotLast;
  }
  return new ownTileClass(elt, tag, flags, length, dom);
};

// A comment too: one Vue leaves for a `v-if` in a root drawn by hand. Wordgard's
// `sync()` would remove it without a tile, and Vue then patches around a node
// that's gone.
const addChromeTile = (tile: CompositeTile, child: ChildNode, flags: number) => {
  if (!(child instanceof Element || child instanceof Text || child instanceof Comment)) return;
  if (child instanceof Element) makeUneditable(child);
  const { WidgetTile } = getTileClasses();
  tile.addChild(synced(new WidgetTile(chrome, null, flags, child)));
};

// What Vue leaves around a fragment (empty text nodes) or for a `v-if` (a
// comment). Never among a content tile's children, nor a mark's elements, in
// the content's flow: Wordgard writes positions there by child index, and its
// `sync()` removes nodes without a tile.
const isAnchor = (node: ChildNode) =>
  node instanceof Comment || (node instanceof Text && !node.length);

const checkAnchors = (nodes: Iterable<ChildNode>, what: string, words: Words) => {
  for (const node of nodes)
    if (isAnchor(node))
      throw new Error(
        `A ${words.name} ${what} holds an empty text node or a comment beside its content: ${words.anchor}`
      );
};

// The view and plot each React mark's tile was built for, and the tile holding
// its content.
const markViews = new WeakMap<Tile, { view: WrapperChildView; plot: Plot }>();
const markContents = new WeakMap<Tile, Tile>();

type MarkBuild = {
  flags: number;
  context: BuildContext;
  fill: (tile: CompositeTile, content: ChildCursor, kept: boolean) => void;
  kept: boolean;
};

// A React mark's tiles, over the DOM its component committed: a wrapper tile
// for its root, and for each element down to its content element, as Wordgard's
// `resolve` walks nested wrappers. Everything else is chrome, a point widget
// beside the content. The content element holds only the content: its text
// couldn't be told from chrome's. `fill` adds the content's tiles, `kept` when
// React kept that element.
const reactMarkTile = (
  view: WrapperChildView,
  mark: Mark,
  dom: Element,
  { flags, context, fill, kept }: MarkBuild
): Tile => {
  const { EltTile } = getTileClasses();
  const handle = shapeOfRoot(dom);
  const { words } = context;
  if (!handle || handle.wrapper)
    throw new Error(`A ${words.name} mark's component must ${words.root}`);
  if (dom.localName != localTagName(view.elt.tagName))
    warnElement(words, "mark", view.elt.tagName, dom.localName);
  const content = contentOf(handle) ?? dom;
  if (!dom.contains(content))
    throw new Error(`A ${words.name} mark's content element is outside it`);
  // Content React remounted in another element: its widget DOM, which React
  // doesn't remove, comes out, to be reused from the pool or dropped.
  const owner = tiledRoot(dom).wgTile;
  const old = owner && markContents.get(owner);
  const moved = !!old && old.dom != content;
  if (old && moved) removeWidgetDOM(old, content);
  let contentTile: Tile | null = null;
  const build = (element: Element, elt: DecoElt, flags: number): Tile => {
    const tile =
      element == content
        ? EltTile.of(elt, null, flags, 0, element)
        : ownTile(elt, null, flags, 0, element);
    shapeTiles.add(tile);
    markTiles.add(tile);
    if (element == content) {
      const cursor = childCursor(element, words);
      fill(tile, cursor, kept && !moved);
      finish(cursor, context);
      contentTile = tile;
    } else {
      checkAnchors(element.childNodes, "mark", words);
      for (const child of [...element.childNodes]) {
        if (child instanceof Element && child.contains(content)) {
          makeEditable(child);
          tile.addChild(build(child, Elt.mk(child.localName, [0]), TileFlag.Wrapper));
        } else {
          addChromeTile(tile, child, TileFlag.Point);
        }
      }
    }
    tile.length = childrenLength(tile);
    return synced(tile);
  };
  const tile = build(dom, view.elt, flags);
  markOfTile.set(tile, mark);
  if (contentTile) markContents.set(tile, contentTile);
  return tile;
};

// A React shape's or wrapper's root, checked, and its content element (a
// wrapper's: the element it wraps), null for an atom.
const shapeRoot = (elt: DecoElt, dom: Element, words: Words) => {
  const handle = shapeOfRoot(dom);
  const what = isComponentWrapper(elt) ? "wrapper" : "shape";
  if (!handle || handle.wrapper != (what == "wrapper"))
    throw new Error(`A ${words.name} ${what}'s component must ${words.root}`);
  if (dom.localName != localTagName(elt.tagName))
    warnElement(words, what, elt.tagName, dom.localName);
  if (handle.wrapper && !handle.content)
    throw new Error(`A ${words.name} wrapper's component must draw ${words.wrapped}`);
  const atom = !handle.wrapper && !elt.hasContent;
  if (atom && handle.content)
    throw new Error(
      `A ${words.name} shape drawing an atom has no content: drop its ${words.content}`
    );
  const content = atom ? null : (contentOf(handle) ?? dom);
  if ((content && !dom.contains(content)) || (handle.wrapper && content == dom))
    throw new Error(
      `A ${words.name} ${what}'s ${handle.wrapper ? "children are" : "content element is"} outside it`
    );
  return { handle, content };
};

// The chrome a React shape draws in its content element. In a container, what
// isn't a node's or a widget's DOM is chrome, before or after the content,
// which React draws as one run.
const contentChrome = (element: Element, container: boolean, words: Words) => {
  const children = [...element.childNodes];
  checkAnchors(children, "shape's content element", words);
  const isChrome = (child: ChildNode) => container && !isContentDOM(child);
  // The content's ends are React's nodes: widget DOM there goes where the
  // cursor puts it, and React mounts new leading chrome after it.
  const isReact = (child: ChildNode) => !isChrome(child) && !widgetDOM.has(child);
  const isContent = children.some(isReact) ? isReact : (child: ChildNode) => !isChrome(child);
  const first = children.findIndex(isContent);
  const last = children.findLastIndex(isContent);
  if (children.slice(first, last + 1).some(isChrome))
    throw new Error(`A ${words.name} shape's chrome is between its content's nodes`);
  const before = first < 0 ? children : children.slice(0, first).filter(isChrome);
  const after = first < 0 ? [] : children.slice(last + 1).filter(isChrome);
  return { before, after };
};

// What a wrapper wraps: the node's shape or an element in it, or the widget
// drawing the node.
const wrappedTile = (wrapper: DecoElt, element: Element, shapeContext: ShapeContext): Tile => {
  const { WidgetTile } = getTileClasses();
  const { inEditable, afterContent, keepShape, context } = shapeContext;
  const { words } = context;
  const [child] = wrapper.children;
  if (child instanceof Elt) return shapeTile(child, null, element, shapeContext);
  if (child === undefined || child === 0 || typeof child == "string" || !isComponentWidget(child))
    throw new Error(`A ${words.name} wrapper wraps an element or a ${words.name} widget`);
  const flags = TileFlag.Point | TileFlag.NodeInner | afterContent;
  const keep = (old: WidgetTile) => keepShape && old.isNodeInner && old.widget.eq(child);
  return reactWidgetTile(
    element,
    context,
    keep,
    (dom) => new WidgetTile(child, null, flags | (inEditable ? uneditableFlag(child, dom) : 0), dom)
  );
};

// A React shape's or wrapper's tiles, over the DOM its component committed:
// walked from the DOM, as the component decides its structure. The elements
// from the root to the content element (a wrapper: to the element it wraps)
// are its structure, everything else is chrome.
const reactShapeTile = (
  elt: DecoElt,
  own: OwnNode,
  dom: Element,
  shapeContext: ShapeContext
): Tile => {
  const tag = own?.tag ?? null;
  const length = own?.length ?? 0;
  const { afterContent, container, blocks, fill, context } = shapeContext;
  const { EltTile } = getTileClasses();
  const { words } = context;
  const { handle, content } = shapeRoot(elt, dom, words);
  // A wrapper around an atom: uneditable, as Wordgard makes a shape without a
  // hole.
  const { inEditable, flag } = uneditable(elt, shapeContext.inEditable);
  if (flag) makeUneditable(dom);
  // Content React remounted in another element: the widget DOM placed in the
  // old one, which React doesn't remove, comes out (to be reused from the
  // pool, or dropped), and the old content's widgets make the pool. A root
  // the component replaced has them on the root it replaced.
  const owner = tiledRoot(dom).wgTile;
  const old = !handle.wrapper && owner ? contentTile(owner) : null;
  const moved = old && old.dom != content ? old : null;
  if (moved) for (const child of moved.children) if (widgetDOM.has(child.dom)) child.dom.remove();
  // The same for what a wrapper wrapped: React may have remounted it, or made
  // its element structure (same name, so React kept it, widget DOM included).
  if (handle.wrapper && content && owner) removeWidgetDOM(owner, content);
  const addChrome = (tile: CompositeTile, child: ChildNode, after: number) =>
    addChromeTile(tile, child, TileFlag.Point | TileFlag.NodeInner | after);
  // The content element: its plot's tiles between the chrome before and after.
  const fillContent = (tile: CompositeTile, element: Element, previous: Tile | null) => {
    tile.flags |= TileFlag.PlotContent;
    const { before, after } = contentChrome(element, container, words);
    for (const child of before) addChrome(tile, child, 0);
    const cursor = childCursor(element, words, new Set([...before, ...after]));
    cursor.lead(before);
    fill(tile, cursor, widgetPool(moved ?? previous));
    for (const child of after) addChrome(tile, child, TileFlag.AfterContent);
    if (blocks) addBlockSeparators(tile, cursor, context);
    finish(cursor, context);
  };
  // An element of the structure: the one on the way to the content is
  // structure, the rest chrome.
  const addStructure = (tile: CompositeTile, element: Element) => {
    let after = 0;
    for (const child of [...element.childNodes]) {
      if (handle.wrapper && child == content) {
        const inside = { ...shapeContext, inEditable, afterContent: after };
        tile.addChild(wrappedTile(elt, content, inside));
        after = TileFlag.AfterContent;
      } else if (child instanceof Element && child.contains(content)) {
        const structure = Elt.mk(child.localName, hole ? [0] : []);
        makeEditable(child);
        tile.addChild(build(child, structure, null, innerFlags | after));
        after = TileFlag.AfterContent;
      } else {
        addChrome(tile, child, after);
      }
    }
  };
  const build = (
    element: Element,
    structure: DecoElt,
    tag: DocNode.Tag | null,
    flags: number
  ): Tile => {
    const previous = element.wgTile ?? null;
    const isContent = element == content && !handle.wrapper;
    const tile = isContent
      ? EltTile.of(structure, tag, flags, length, element)
      : ownTile(structure, tag, flags, length, element);
    shapeTiles.add(tile);
    if (isContent) fillContent(tile, element, previous);
    else addStructure(tile, element);
    if (!(tile.flags & TileFlag.Atom)) tile.length = childrenLength(tile);
    return synced(tile);
  };
  // Without a hole (a wrapper around an atom), Wordgard's flags for a shape
  // without content.
  const hole = elt.hasContent;
  const innerFlags = shapeFlags(hole, false);
  return build(dom, elt, tag, shapeFlags(hole, !!tag) | flag | afterContent);
};

// Takes the widget DOM under `tile` out of the page, unless it's in `keep`.
const removeWidgetDOM = (tile: Tile, keep: Element) => {
  for (const child of tile.children) {
    if (!widgetDOM.has(child.dom)) removeWidgetDOM(child, keep);
    else if (!keep.contains(child.dom)) child.dom.remove();
  }
};

// A plot whose content is blocks: no text, so no browser edits in its content
// element itself.
const isContainer = (node: DocNode) => node.isPlot && !node.isTextblock && !node.isInline;

// A plot whose content is blocks, which Wordgard puts block buffers in.
const holdsBlocks = (node: DocNode) => node.isPlot && !node.inlineContent;

// Whether a React shape's content is text, from the node its tile was built
// for (records only come once it's built).
// The node tile a React shape's or wrapper's root is drawn in.
const nodeTileOf = (root: Element) => {
  let tile = root.wgTile;
  while (tile && !tile.tag) tile = tile.parent ?? undefined;
  return tile;
};

const holdsText = (root: Element) => {
  const tile = nodeTileOf(tiledRoot(root));
  const view = tile && tileViews.get(tile);
  return !view || !isContainer(view.node);
};

// The DOM a container's content is made of: elements React drew for nodes,
// mark wrappers and React widgets, and native widgets' DOM.
const isContentDOM = (node: ChildNode) =>
  widgetDOM.has(node) ||
  (node instanceof Element &&
    (viewRoots.has(node) || !!shapeOfRoot(node) || widgetRoots.has(node)));

const isChromeTile = (tile: Tile) =>
  tile instanceof getTileClasses().WidgetTile && tile.widget == chrome;

const warned = new Set<string>();

// A React shape, wrapper or mark whose component's root isn't the element its Elt
// names: `target` selectors match the Elt, and plain Wordgard draws it.
const warnElement = (
  words: Words,
  what: "shape" | "wrapper" | "mark",
  expected: string,
  found: string
) => {
  const key = `${words.name}:${what}:${expected}>${found}`;
  if (warned.has(key)) return;
  warned.add(key);
  const fix = {
    shape: `draw the element its shape says (the node type's, or the one given to \`of\`), or pass <${found}> to \`of\``,
    wrapper: "give createWrapper the element its component draws",
    mark: "give createMarkShape the element its component draws",
  }[what];
  console.error(
    `A ${words.name} ${what}'s component drew <${found}> where its ${what} says <${expected}>: ${fix}`
  );
};

// Whether a React shape whose structure changed is drawn in a tile's DOM: the
// tile can't be kept whole.
const holdsChanged = (tile: Tile, context: BuildContext) => {
  for (const root of context.changedShapes) if (tile.dom.contains(root)) return true;
  return false;
};

// The flag Wordgard's `sync()` sets once a tile's DOM matches it.
const synced = <T extends { flags: number }>(tile: T) => {
  tile.flags |= TileFlag.Synced;
  return tile;
};

const setAttributes = (dom: Element, attrs: Attributes) => {
  const wanted = attrsToRecord(attrs);
  for (const name of dom.getAttributeNames())
    if (!Object.hasOwn(wanted, name)) dom.removeAttribute(name);
  for (const [name, value] of Object.entries(wanted))
    if (dom.getAttribute(name) != value) dom.setAttribute(name, value);
};

// Puts back the DOM React committed where the browser or a script changed it
// (the tiles Wordgard's DOM observer marked Dirty), so React's diff applies to
// it. Wordgard's `sync()` restores children and text, not attributes, and
// keeps widget DOM, which the old tiles hold. The root of a node drawn with
// its wrappers' props keeps its attributes: they're React's (NodeRootProps),
// beyond its shape's, and React sets none it already committed. Typing marks
// every ancestor Dirty. A composition's node stays as
// the browser left it: removing it, even for a moment, would move the
// selection out of it. Returns the widgets that were changed, which `sync()`
// marks clean.
const restore = (tile: Tile, composing: ChildNode | null) => {
  if (composing) keepComposing(composing);
  const { EltTile, WidgetTile } = getTileClasses();
  const dirty = new Set<Node>();
  const resetAttributes = (tile: Tile) => {
    if (!(tile.flags & TileFlag.Dirty)) return;
    if (tile instanceof EltTile && !shapeTiles.has(tile) && !isDrawnRoot(tile.dom))
      setAttributes(tile.dom, tile.elt.attrs);
    else if (tile instanceof WidgetTile) dirty.add(tile.dom);
    tile.children.forEach(resetAttributes);
  };
  resetAttributes(tile);
  tile.sync();
  return dirty;
};

// Makes the old tree hold the composition's node as it is, so `sync()` leaves
// it: its tiles marked clean, or a clean tile of its own when the browser made
// it, where it sits among its siblings.
const keepComposing = (node: ChildNode) => {
  const parent = node.parentNode?.wgTile;
  const own = node.wgTile;
  const clean = (tile: Tile) => {
    tile.flags &= ~TileFlag.Dirty;
    tile.children.forEach(clean);
  };
  if (own && own.parent == parent) {
    clean(own);
    return;
  }
  if (!(parent instanceof DocTile || parent instanceof getTileClasses().EltTile)) return;
  let index = parent.children.length;
  for (let next = node.nextSibling; next; next = next.nextSibling) {
    const found = parent.children.findIndex((child) => child.dom == next);
    if (found > -1) {
      index = found;
      break;
    }
  }
  const { TextTile } = getTileClasses();
  const tile =
    node instanceof Text
      ? new TextTile(node.nodeValue ?? "", node, TileFlag.Composition)
      : browserTile(elementOf(node, "the composition"));
  parent.children.splice(index, 0, synced(tile));
  tile.parent = parent;
};

const keepsAll = (changes: readonly number[]) => {
  for (let i = 1; i < changes.length; i += 2) if (changes[i] != -1) return false;
  return true;
};

type BuildOptions = {
  wg: Wordgard;
  old: RenderedDocTile | null;
  changes: readonly number[] | null;
  dirty: ReadonlySet<Node>;
  composition?: CompositionView | null;
};

// What an update redraws: the ranges `changes` covers, around the composition,
// with the plots that replaced others.
type Redraw = {
  changes: readonly number[] | null;
  composition: CompositionView | null;
  replaced: WeakMap<Plot, Plot>;
};

// Lays out the document from Wordgard's decorations, keeping the layout of
// plots outside the ranges `redraw.changes` redraws (all, without changes).
const layout = (
  entry: Entry,
  state: GardState,
  decoSet: DecoSet,
  { changes, composition, replaced }: Redraw = {
    changes: null,
    composition: null,
    replaced: new WeakMap(),
  }
) => {
  const previous = entry.composition;
  const composing = new Set<Plot>();
  for (const view of [previous, composition])
    if (view) for (const plot of [state.doc, view.plot, ...view.path]) composing.add(plot);
  return iterDeco(
    {
      deco: new DecoIterator(state, decoSet),
      pass: {},
      store: entry.store,
      changes,
      layouts: entry.layouts,
      atoms: entry.atoms,
      composition,
      composing,
      replaced,
      words: entry.renderer.words,
    },
    state.doc,
    0
  );
};

// A framework's doc tile class, and what makes its renderer.
export type DocTileKind<R extends Renderer> = { Tile: TileClass; create: RendererFactory<R> };

// A content element's entry, with the renderer `create` makes for it, which
// also commits the editor's measures' writes.
const newEntry = <R extends Renderer>(
  dom: Element,
  wg: Wordgard,
  { Tile, create }: DocTileKind<R>
) => {
  const store: RenderStore = { keys: new WeakMap(), pending: new Map() };
  const failures: Failures = { error: null, count: 0, built: 0 };
  const renderer = create(dom, {
    wg,
    store,
    failed: (thrown) => {
      failures.error = { thrown };
      failures.count++;
    },
  });
  editorOf(wg).batch = renderer.batch;
  const entry: Entry = {
    renderer,
    Tile,
    last: null,
    store,
    rendered: { texts: new WeakMap(), wrappers: new WeakMap() },
    layouts: new WeakMap(),
    atoms: new WeakSet(),
    composition: null,
    failures,
  };
  roots.set(dom, entry);
  return { entry, renderer };
};

// Throws what a component threw rendering the document, once.
const throwRenderError = (entry: Entry) => {
  const { error } = entry.failures;
  entry.failures.error = null;
  if (error) throw error.thrown;
};

// The first layout, keys included.
const firstLayout = (state: GardState, entry: Entry): Laid => {
  checkRenderable(state.doc, entry.renderer.words);
  addFreshKeys(entry.store.keys, state.doc);
  const decoSet = getDecoSet(state);
  return { state, decoSet, views: layout(entry, state, decoSet) };
};

// What a renderer throws when it can't commit inside the flush (React, from
// inside a React render or commit); ReactWordgard asks for another flush.
export class RefusedUpdate extends Error {}

// A tree drawn by the renderer `create` makes for `dom`, as Wordgard's
// DocTile.create draws one.
export const createDocTile = (
  kind: DocTileKind<Renderer>,
  state: GardState,
  dom: Element,
  wg: Wordgard
) => {
  if (!roots.has(dom)) {
    // Wordgard's own tests build trees in elements already drawn.
    dom.replaceChildren();
    newEntry(dom, wg, kind);
  }
  return render(dom, firstLayout(state, rootOf(dom)), {
    wg,
    old: null,
    changes: null,
    dirty: new Set(),
  });
};

// For an editor drawn in the app's tree: the renderer draws the document when
// the app mounts it, which then calls `mountDocTile`. Until then the tree is
// empty; Wordgard doesn't flush an editor that isn't in the page.
export const hostDocTile = (
  kind: DocTileKind<HostedRenderer>,
  state: GardState,
  dom: Element,
  wg: Wordgard
) => {
  dom.replaceChildren();
  const { entry, renderer } = newEntry(dom, wg, kind);
  const laid = firstLayout(state, entry);
  entry.last = laid;
  renderer.prepare(state, laid.views);
  return new kind.Tile(state, dom, null, laid.decoSet);
};

// Builds the tiles over what the app committed, for its first commit or a
// commit after it was unmounted.
export const mountDocTile = (dom: Element, wg: Wordgard, old: DocTile) => {
  const entry = rootOf(dom);
  throwRenderError(entry);
  const { last } = entry;
  if (!last) throw new Error("Nothing rendered to mount");
  return build(dom, last, {
    wg,
    old: old instanceof RenderedDocTile ? old : null,
    changes: null,
    dirty: new Set(),
  });
};

// Runs inside Wordgard's flush, where its DOM observer ignores mutations, so
// the renderer commits synchronously here, with the state the hooks read. Then
// builds the tiles.
const render = (dom: Element, laid: Laid, options: BuildOptions) => {
  const { state, views } = laid;
  const entry = rootOf(dom);
  const editor = editorOf(options.wg);
  const before = { state: editor.store.getState(), last: entry.last };
  entry.last = laid;
  let takeBack = () => {};
  try {
    whileCommitting(dom, () =>
      entry.renderer.commit(state, views, () => {
        takeBack = publishCells(entry.store);
        editor.publish(state);
      })
    );
  } catch (error) {
    // The tiles can't be built over DOM the renderer hasn't committed. It
    // draws what the stores then hold, so they get back what it last
    // committed, and Wordgard, which keeps the update pending, redraws on its
    // next flush.
    if (error instanceof RefusedUpdate) {
      takeBack();
      entry.last = before.last;
      editor.publish(before.state);
    }
    throw error;
  }
  throwRenderError(entry);
  entry.store.pending.clear();
  return build(dom, laid, options);
};

// Builds the tiles over the DOM the renderer committed, puts widget DOM in
// place, and connects and disconnects widgets as Wordgard's updateRanges does.
const build = (
  dom: Element,
  { state, decoSet, views }: Laid,
  { wg, old, changes, dirty, composition = null }: BuildOptions
) => {
  const entry = rootOf(dom);
  entry.composition = composition;
  const tile = new entry.Tile(state, dom, composition?.wrapCursor ?? null, decoSet);
  const { words } = entry.renderer;
  const cursor = childCursor(dom, words);
  const context: BuildContext = {
    words,
    keys: entry.store.keys,
    rendered: entry.rendered,
    composition,
    wg,
    changes,
    reused: new Map(),
    oldWidgets: !!old?.widgets,
    toConnect: [],
    taken: new Set(),
    strays: [],
    dirty,
    changedShapes: takeShapeChanges(wg),
  };
  // Wordgard's content element stays; the renderer's children in it only in
  // an update (a mount draws them anew).
  addChildTiles(tile, views, {
    plot: state.doc,
    cursor,
    context,
    pool: widgetPool(old),
    pos: 0,
    kept: !!changes && !!old,
  });
  if (holdsBlocks(state.doc)) addBlockSeparators(tile, cursor, context);
  finish(cursor, context);
  for (const stray of context.strays) if (!context.taken.has(stray)) stray.remove();
  // What the build itself moved (widget DOM, strays) isn't a shape's change.
  takeShapeChanges(wg);
  tile.length = state.doc.length;
  tile.widgets = context.oldWidgets || context.taken.size > 0;
  if (wg.connected) {
    if (old?.widgets) for (const child of old.children) child.disconnect(context.reused);
    for (const widget of context.toConnect) widget.connect();
  }
  entry.failures.built = entry.failures.count;
  return synced(tile);
};

// Our DocTile. Each framework's subclass says how it's created
// (`createDocTile`, `hostDocTile`); the build makes trees of that class.
export class RenderedDocTile extends DocTile {
  // Whether this tree, or one before it, held widget DOM: those get
  // disconnected when dropped.
  widgets = false;

  // Wordgard's own `update` diffs the decorations and calls this with the
  // ranges to redraw, decoration changes included.
  // eslint-disable-next-line max-params -- Wordgard's DocTile.updateRanges, which this overrides
  updateRanges(
    state: GardState,
    decoSet: DecoSet,
    ranges: readonly number[],
    wg: Wordgard,
    info?: CompositionInfo | null
  ) {
    const entry = rootOf(this.dom);
    // Other node wrappers: everything is laid out and built again. Not as
    // updates (Wordgard's way for its decoration facets): React remounts a
    // node whose wrappers changed, and an update would keep its old tiles.
    // Unchanged nodes keep their keys (mapKeys), so only wrapped ones remount.
    const changes = entry.renderer.redrawsAll(this.state, state)
      ? [this.state.doc.length, state.doc.length]
      : ranges;
    const editor = editorOf(wg);
    if (editor.measures.size) wg.scheduleDOMRead(editor.readMeasures);
    // The renderer dropped the document on an error, which it reported:
    // nothing of the last draw is left to restore or keep, so it's drawn as at
    // first.
    if (entry.failures.built != entry.failures.count) {
      entry.failures.error = null;
      checkRenderable(state.doc, entry.renderer.words);
      addFreshKeys(entry.store.keys, state.doc);
      entry.store.pending.clear();
      const views = layout(entry, state, decoSet);
      return render(
        this.dom,
        { state, decoSet, views },
        {
          wg,
          old: this,
          changes: null,
          dirty: new Set(),
        }
      );
    }
    const previous = entry.composition;
    if (keepsAll(changes) && !info && !previous) {
      entry.renderer.batch(() => editor.publish(state));
      throwRenderError(entry);
      // React decorations drawing from the state committed there, and no build
      // follows to take their changes.
      rebuildRoots(takeShapeChanges(wg), wg);
      return this;
    }
    checkRenderable(state.doc, entry.renderer.words);
    const composition = info ? compositionView(state.doc, info, changes, entry.rendered) : null;
    const replaced = mapKeys(entry.store.keys, this.state.doc, state.doc, changes);
    const views = layout(entry, state, decoSet, { changes, composition, replaced });
    const node = composition?.node ?? null;
    const dirty = restore(this, node);
    // A composition that's over: the renderer's node gets back what it
    // committed there, what the browser made goes.
    if (previous?.node && previous.node != node) {
      if (previous.rendered) previous.node.nodeValue = previous.rendered.text;
      else previous.node.remove();
    }
    return render(
      this.dom,
      { state, decoSet, views },
      {
        wg,
        old: this,
        changes,
        dirty,
        composition,
      }
    );
  }
}

// The tile holding a plot's content, inside a node tile's shape.
const contentTile = (tile: Tile): Tile | null => {
  if (tile.flags & TileFlag.PlotContent) return tile;
  for (const child of tile.children) {
    const found = child.isNodeInner ? contentTile(child) : null;
    if (found) return found;
  }
  return null;
};

// What a rebuild outside the flush builds with.
const rebuildContext = (wg: Wordgard): BuildContext => {
  const entry = rootOf(wg.contentDOM);
  const length = entry.last?.state.doc.length;
  return {
    words: entry.renderer.words,
    keys: entry.store.keys,
    rendered: entry.rendered,
    composition: entry.composition,
    wg,
    // Nothing changed in the document: widgets map to where they were.
    changes: length === undefined ? null : [length, -1],
    reused: new Map(),
    oldWidgets: false,
    toConnect: [],
    taken: new Set(),
    strays: [],
    dirty: new Set(),
    changedShapes: new Set(),
  };
};

// Puts the content's old tiles in `tile` when React kept its element: they're
// over the same DOM, in the same order.
const keepContent = (
  old: Tile,
  tile: CompositeTile,
  cursor: ChildCursor,
  context: BuildContext
) => {
  for (const child of old.children) {
    if (isChromeTile(child)) continue;
    if (widgetDOM.has(child.dom)) cursor.place(child.dom);
    else if (cursor.next() != child.dom)
      throw new Error(`A ${context.words.name} decoration's content moved`);
    context.reused.set(child, Reused.Full);
    tile.addChild(child);
  }
};

// Puts a rebuilt tile in the old one's place, and connects and disconnects as
// the build does.
const replaceTile = (old: Tile, tile: Tile, context: BuildContext) => {
  const { parent } = old;
  if (!parent) return;
  parent.children[parent.children.indexOf(old)] = tile;
  tile.parent = parent;
  // Wordgard finds a tile from its DOM and checks the tree owns it: the old one
  // and its DOM, now React's elsewhere, are out of the tree.
  old.parent = null;
  for (const stray of context.strays) if (!context.taken.has(stray)) stray.remove();
  // What wasn't kept is disconnected: the content React remounted, and the
  // widgets around it in a wrapped shape React remounted.
  if (context.wg.connected) {
    old.disconnect(context.reused);
    for (const widget of context.toConnect) widget.connect();
  }
};

// Builds a React shape's node tile again over React's DOM, outside the flush,
// after its component committed on its own: the content's tiles are kept when
// the content element is the same, built again from their views when React
// remounted it.
const rebuildShape = (old: Tile, wg: Wordgard) => {
  const view = tileViews.get(old);
  const dom = old.dom instanceof Element ? currentRoot(old.dom) : old.dom;
  // Gone with content an earlier rebuild found remounted.
  if (!dom.isConnected) return;
  if (!view || !old.parent || !(view.shape instanceof Elt)) return;
  const context = rebuildContext(wg);
  const { node, shape, children } = view;
  const oldContent = contentTile(old);
  const contentStart = old.posBefore + 1;
  const fill = (tile: CompositeTile, cursor: ChildCursor, pool: WidgetPool) => {
    if (oldContent && oldContent.dom == tile.dom) keepContent(oldContent, tile, cursor, context);
    else if (node.isPlot && children)
      addChildTiles(tile, children, {
        plot: node,
        cursor,
        context,
        pool,
        pos: contentStart,
        kept: false,
      });
  };
  const tag = node.isPlot ? node.tag : node;
  const tile = shapeTile(shape, { tag, length: node.length }, elementOf(dom, node.name), {
    inEditable: true,
    container: isContainer(node),
    blocks: holdsBlocks(node),
    afterContent: 0,
    keepShape: true,
    fill,
    context,
  });
  tileViews.set(tile, view);
  viewTiles.set(view, tile);
  replaceTile(old, tile, context);
};

// The same for a React mark's tile.
const rebuildMark = (old: Tile, wg: Wordgard) => {
  const found = markViews.get(old);
  const mark = markOfTile.get(old);
  const dom = old.dom instanceof Element ? currentRoot(old.dom) : old.dom;
  if (!dom.isConnected || !found || !mark || !old.parent) return;
  const { view, plot } = found;
  const context = rebuildContext(wg);
  const oldContent = markContents.get(old);
  const pos = old.posBefore;
  const fill = (tile: CompositeTile, cursor: ChildCursor) => {
    if (oldContent && oldContent.dom == tile.dom) {
      keepContent(oldContent, tile, cursor, context);
      return;
    }
    addChildTiles(tile, view.children, {
      plot,
      cursor,
      context,
      pool: widgetPool(oldContent ?? null),
      pos,
      kept: false,
    });
    if (holdsBlocks(plot)) addBlockSeparators(tile, cursor, context);
  };
  const flags = old.flags & (TileFlag.Wrapper | TileFlag.Spanning);
  const element = elementOf(dom, "a mark");
  const tile = reactMarkTile(view, mark, element, { flags, context, fill, kept: false });
  markViews.set(tile, found);
  replaceTile(old, tile, context);
};

// The same for a widget whose component replaced its root: a tile over the
// new root, connected anew.
const rebuildWidget = (old: WidgetTile, wg: Wordgard) => {
  const dom = old.dom instanceof Element ? currentRoot(old.dom) : old.dom;
  if (dom == old.dom || !(dom instanceof Element) || !dom.isConnected || !old.parent) return;
  const { WidgetTile } = getTileClasses();
  const context = rebuildContext(wg);
  const flags = (old.flags & ~TileFlag.Uneditable) | uneditableFlag(old.widget, dom);
  const tile = synced(new WidgetTile(old.widget, old.tag, flags, dom, old.length));
  const view = tileViews.get(old);
  if (view) {
    tileViews.set(tile, view);
    viewTiles.set(view, tile);
  }
  context.toConnect.push(tile);
  replaceTile(old, tile, context);
};

// Each ReactWordgard's DOM observer's MutationObserver, replaced so records
// are sorted before Wordgard reads them (`sortRecords`), and the React shapes
// whose structure changed.
const shapeObservers = new WeakMap<
  Wordgard,
  { observer: MutationObserver; changed: Set<Element>; discard: () => void }
>();

export const observeShapes = (wg: Wordgard, queue: (records: MutationRecord[]) => void) => {
  const changed = new Set<Element>();
  // Wordgard also takes records outside the flush (`focus`, through `clear`):
  // the shapes are rebuilt there too, before it reads the tiles.
  class ShapeObserver extends MutationObserver {
    takeRecords() {
      const kept = sortRecords(super.takeRecords(), changed, holdsText, wg.contentDOM);
      rebuildShapes(wg);
      return kept;
    }

    // Records not delivered yet, unsorted.
    pending() {
      return super.takeRecords();
    }

    // What the rebuild itself moved (widget DOM, strays), not an edit.
    discard() {
      super.takeRecords();
    }
  }
  const observer = new ShapeObserver((records) => {
    const kept = sortRecords(
      [...records, ...observer.pending()],
      changed,
      holdsText,
      wg.contentDOM
    );
    if (kept.length) queue(kept);
    rebuildShapes(wg);
  });
  shapeObservers.set(wg, { observer, changed, discard: () => observer.discard() });
  return observer;
};

// The React shapes whose structure changed, for the build in the flush.
const takeShapeChanges = (wg: Wordgard): ReadonlySet<Element> => {
  const found = shapeObservers.get(wg);
  if (!found) return new Set();
  found.observer.takeRecords();
  const changed = new Set(found.changed);
  found.changed.clear();
  return changed;
};

// Rebuilds, outside the flush, the tiles of the React shapes whose component
// changed their structure; the flush's build does it inside.
const rebuildShapes = (wg: Wordgard) => {
  const found = shapeObservers.get(wg);
  if (!found || editorOf(wg).flushing || !roots.has(wg.contentDOM)) return;
  if (!found.changed.size) return;
  rebuildRoots(found.changed, wg);
  found.changed.clear();
  found.discard();
};

// A node holding several changed roots (a React wrapper and the shape it
// wraps) is rebuilt once, whole. A React mark's tile is rebuilt on its own, as
// is a widget's whose root was replaced. A replaced root's tiles are the old
// root's.
const rebuildRoots = (changed: ReadonlySet<Element>, wg: Wordgard) => {
  const { WidgetTile } = getTileClasses();
  const tiles = new Set<Tile>();
  for (const root of changed) {
    if (!root.isConnected) continue;
    const tiled = tiledRoot(root);
    const own = tiled.wgTile;
    const alone =
      own && (markOfTile.has(own) || (own instanceof WidgetTile && tiled != root)) ? own : null;
    const tile = alone ?? nodeTileOf(tiled);
    if (tile) tiles.add(tile);
  }
  // The deepest first: an ancestor rebuilt keeps its content's tiles, which
  // must be over the content's current DOM (a nested root replaced).
  const depth = (tile: Tile) => {
    let found = 0;
    for (let at = tile.parent; at; at = at.parent) found++;
    return found;
  };
  for (const tile of [...tiles].sort((a, b) => depth(b) - depth(a)))
    if (markOfTile.has(tile)) rebuildMark(tile, wg);
    else if (tile instanceof WidgetTile) rebuildWidget(tile, wg);
    else rebuildShape(tile, wg);
};
