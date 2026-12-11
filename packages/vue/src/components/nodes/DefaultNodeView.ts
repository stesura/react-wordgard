// Adapted from react-wordgard's DefaultNodeView for Vue: a node renders as its decorated shape
// (buildNodeShape), its content in the hole as the hole element's own children, Vue shapes,
// wrappers and widgets as their components, inside the node's wrappers (NodeWrapperView). A
// component with one root, given its node's cell: it renders when the cell gets a new view, not
// when its list renders again, as react-wordgard's. Native widgets draw nothing: the doc tile puts
// their DOM in place.
import {
  Text,
  type VNode,
  createVNode,
  defineComponent,
  h,
  inject,
  onBeforeUpdate,
  onUnmounted,
  shallowRef,
} from "vue";
import { Elt, type Node } from "wordgard/doc";

import {
  type ChildView,
  type DecoElt,
  type NodeCell,
  type NodeView,
  attrsToRecord,
  drawnRoot,
  isComponentWidget,
  localTagName,
  nodePos,
  shapePart,
  shapeSelected,
  viewRoot,
  wrappedPart,
} from "@stesura/wordgard-view";
import { NodeWrappersKey } from "../../contexts/EditorContext.js";
import { type DOMRef, withRef } from "../../helpers/refs.js";
import { updateInFlush } from "../../sync.js";
import { vueWords } from "../../words.js";
import { type DrawnList, drawList } from "../drawList.js";
import { NodeWrapperView } from "../NodeWrapperView.js";
import { ShapeView } from "../ShapeView.js";
import { WidgetView } from "../WidgetView.js";
import { WrapperView } from "../WrapperView.js";

// ChildNodeViews's renderChildViews.
type Content = (views: readonly ChildView[]) => VNode[];

// What every part of a node's shape is drawn with: the node, its content's
// views (for a Vue shape) and vnodes (for the hole of one Wordgard draws, kept
// or `fresh`), and whether the node is selected, for the Vue decorations in it.
type NodeDraw = {
  node: Node;
  views: readonly ChildView[] | null;
  content: Content;
  fresh: Content;
  selected: boolean;
  // It has node wrappers, whose attributes fall through to its root element.
  wrapped: boolean;
};

// Where a part is drawn: its key among its siblings, the ref to its element,
// and whether it's the node's root.
type PartPlace = { key?: number; ref?: DOMRef; root?: boolean };

const renderShape = (
  draw: NodeDraw,
  shape: DecoElt,
  inEditable: boolean,
  { key, ref, root = false }: PartPlace = {}
): VNode => {
  const { node, selected } = draw;
  const part = shapePart(shape, inEditable, vueWords);
  if (part.kind == "widget") {
    const { widget, attrs } = part;
    return h(WidgetView, { key, widget, attrs, selected, outerRef: ref });
  }
  const { elt, inEditable: inner } = part;
  if (part.kind == "shape")
    return h(ShapeView, { key, elt, node, content: draw.views, selected, outerRef: ref });
  if (part.kind == "wrapper") {
    // Drawn in the wrapper's own render, which can put it elsewhere: the
    // content's vnodes are made anew.
    const fresh = { ...draw, content: draw.fresh };
    const wrapped = (wrappedRef: DOMRef) => renderWrapped(fresh, elt, inner, wrappedRef);
    return h(WrapperView, { key, elt, node, wrapped, selected, outerRef: ref });
  }
  const children: VNode[] = [];
  elt.children.forEach((child, i) => {
    if (child === 0) children.push(...(draw.views ? draw.content(draw.views) : []));
    else if (typeof child == "string") children.push(createVNode(Text, { key: i }, child));
    else if (child instanceof Elt) children.push(renderShape(draw, child, inner, { key: i }));
    else if (isComponentWidget(child))
      children.push(h(WidgetView, { key: i, widget: child, selected }));
  });
  // Vue sets some props as DOM properties (`src`, `width`): `^` sets the
  // attribute, as Wordgard does. A wrapped node's root takes plain names, so
  // Vue merges its `class` and `style` with its wrappers' fallthrough ones.
  const props = root && draw.wrapped ? attrsToRecord(elt.attrs) : attrsToRecord(elt.attrs, "^");
  const vnode = h(localTagName(elt.tagName), { key, ...props }, children);
  return ref ? withRef(vnode, ref) : vnode;
};

// What a Vue wrapper wraps (wrappedPart).
const renderWrapped = (
  draw: NodeDraw,
  wrapper: DecoElt,
  inEditable: boolean,
  ref: DOMRef
): VNode => {
  const child = wrappedPart(wrapper, draw.node, vueWords);
  return child instanceof Elt
    ? renderShape(draw, child, inEditable, { ref })
    : h(WidgetView, { widget: child, selected: draw.selected, outerRef: ref });
};

// `widgetRef` gets the root of a node drawn as a Vue widget, `rootRef` any
// other.
type NodeRefs = { readonly rootRef: DOMRef; readonly widgetRef: DOMRef };

// Only element shapes and Vue widgets get a DefaultNodeView (ChildNodeViews).
const drawView = (
  { node, shape, children }: NodeView,
  wrapped: boolean,
  { rootRef, widgetRef }: NodeRefs,
  { content, fresh }: { content: Content; fresh: Content }
): VNode => {
  if (!(shape instanceof Elt)) return h(WidgetView, { widget: shape, outerRef: widgetRef });
  const views = node.isPlot ? children : null;
  const draw = { node, views, content, fresh, selected: shapeSelected(shape), wrapped };
  return renderShape(draw, shape, true, { ref: rootRef, root: true });
};

export const DefaultNodeView = defineComponent(
  (props: { cell: NodeCell; content: Content }) => {
    // A reconfiguration changing the wrappers draws a node whose view is kept.
    const wrappers = inject(NodeWrappersKey, null);
    updateInFlush();
    // The node's root element, for its wrappers' `getPos`.
    const root: { root: Element | null } = { root: null };
    const getPos = nodePos(root, vueWords.name);
    let wrapped = false;
    // A wrapped node's root takes its wrappers' attributes: Vue's, as a Vue
    // shape's root's are (sortRecords drops those records).
    const widgetRef: DOMRef = (dom) => {
      root.root = dom;
      if (wrapped) drawnRoot(dom);
    };
    const refs: NodeRefs = {
      rootRef: (dom) => {
        viewRoot(dom);
        widgetRef(dom);
      },
      widgetRef,
    };
    // Its cell's view, which the cell's listener sets inside the flush. One
    // per node: a hook's state would cost each a watcher.
    let cell = props.cell;
    const drawn = shallowRef(cell.view);
    const redraw = () => {
      drawn.value = cell.view;
    };
    cell.listener = redraw;
    const unlisten = () => {
      if (cell.listener == redraw) cell.listener = null;
    };
    // Before the render, where setting `drawn` doesn't schedule it again.
    onBeforeUpdate(() => {
      if (props.cell == cell) return;
      unlisten();
      cell = props.cell;
      cell.listener = redraw;
      redraw();
    });
    onUnmounted(unlisten);
    // The content's vnodes and the shape they were drawn in, kept while both
    // are: the same shape puts them in the same place.
    let content: { shape: DecoElt; list: DrawnList } | null = null;
    let nodeProps = { node: cell.view.node, getPos };
    return () => {
      const view = drawn.value;
      const components = wrappers?.value.of(view.node.type);
      wrapped = !!components;
      // Node wrappers draw it in their own render, which can put it elsewhere.
      const last = components ? null : content;
      content = null;
      const { shape } = view;
      const list = (views: readonly ChildView[]) => {
        if (components || !(shape instanceof Elt)) return props.content(views);
        const next = drawList(views, last?.shape.eq(shape) ? last.list : null, props.content);
        content = { shape, list: next };
        return next.vnodes;
      };
      const drawing = () => drawView(view, wrapped, refs, { content: list, fresh: props.content });
      if (!components) return drawing();
      if (nodeProps.node != view.node) nodeProps = { node: view.node, getPos };
      return h(NodeWrapperView, { components, index: 0, nodeProps, draw: drawing });
    };
  },
  { props: ["cell", "content"] }
);
