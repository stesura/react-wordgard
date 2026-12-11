// Named after react-prosemirror's DefaultNodeView, rewritten for Wordgard: a node renders as its
// decorated shape (buildNodeShape). Every Wordgard node type has a shape, so there's no missing
// `toDOM` to check for. Native widgets draw nothing: ReactDocTile puts their DOM in place.
import React, {
  Component,
  type ComponentType,
  type ContextType,
  type ReactElement,
  type ReactNode,
  createElement,
} from "react";
import { Elt, type Node } from "wordgard/doc";

import { NodeWrapperContext } from "../../contexts/NodeWrapperContext.js";
import { DrawnRoot, NodeRootPropsBoundary } from "../NodeRootProps.js";
import type { NodeWrappers } from "../../decorations/ReactNodeWrapper.js";
import {
  type ChildView,
  type DecoElt,
  type NodeCell,
  type NodeView,
  isComponentWidget,
  nodePos,
  shapePart,
  shapeSelected,
  viewRoot,
  wrappedPart,
} from "@stesura/wordgard-view";
import { attrsToRecord, eltProps, reactTagName } from "../../helpers/index.js";
import { ShapeView } from "../ShapeView.js";
import { WidgetView } from "../WidgetView.js";
import { reactWords } from "../../words.js";
import { WrapperView } from "../WrapperView.js";

// ChildNodeViews, which draws a node's content.
type Content = ComponentType<{ views: readonly ChildView[] }>;

type Props = {
  cell: NodeCell;
  Content: Content;
};

// What every part of a node's shape is drawn with: the node, its content for
// the hole, and whether the node is selected, for the React decorations in it.
type NodeDraw = {
  node: Node;
  content: ReactNode;
  selected: boolean;
  /** It has node wrappers: an element Wordgard draws for it takes their props (`NodeRootProps`). */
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
): ReactElement => {
  const { node, content, selected } = draw;
  const part = shapePart(shape, inEditable, reactWords);
  if (part.kind == "widget")
    return (
      <WidgetView
        key={key}
        widget={part.widget}
        attrs={part.attrs}
        selected={selected}
        outerRef={ref}
      />
    );
  const { elt, inEditable: inner } = part;
  if (part.kind == "shape")
    return (
      <ShapeView
        key={key}
        elt={elt}
        node={node}
        content={content}
        selected={selected}
        outerRef={ref}
      />
    );
  if (part.kind == "wrapper")
    return (
      <WrapperView
        key={key}
        elt={elt}
        node={node}
        wrapped={(wrappedRef) => renderWrapped(draw, elt, inner, wrappedRef)}
        selected={selected}
        outerRef={ref}
      />
    );
  const children = elt.children.map((child, i) => {
    if (child === 0) return content;
    if (typeof child == "string") return child;
    if (child instanceof Elt) return renderShape(draw, child, inner, { key: i });
    return isComponentWidget(child) ? (
      <WidgetView key={i} widget={child} selected={selected} />
    ) : null;
  });
  if (root && draw.wrapped)
    return createElement(DrawnRoot, {
      key,
      node,
      tagName: elt.tagName,
      attrs: attrsToRecord(elt.attrs),
      elementRef: ref,
      children,
    });
  const props = {
    key,
    ref,
    suppressContentEditableWarning: true,
    ...eltProps(elt.tagName, attrsToRecord(elt.attrs)),
  };
  return createElement(reactTagName(elt.tagName), props, ...children);
};

// What a React wrapper wraps (wrappedPart).
const renderWrapped = (
  draw: NodeDraw,
  wrapper: DecoElt,
  inEditable: boolean,
  ref: (dom: Element | null) => void
): ReactElement => {
  const child = wrappedPart(wrapper, draw.node, reactWords);
  return child instanceof Elt ? (
    renderShape(draw, child, inEditable, { ref })
  ) : (
    <WidgetView widget={child} selected={draw.selected} outerRef={ref} />
  );
};

type DOMRef = (dom: Element | null) => void;

// `widgetRef` gets the root of a node drawn as a React widget, `rootRef` any
// other.
type NodeRefs = { readonly rootRef: DOMRef; readonly widgetRef: DOMRef };

const draw = (
  { node, shape, children }: NodeView,
  wrapped: boolean,
  { rootRef, widgetRef }: NodeRefs,
  Content: Content
) => {
  if (!(shape instanceof Elt))
    return isComponentWidget(shape) ? <WidgetView widget={shape} outerRef={widgetRef} /> : null;
  // Keyed, so React keeps the content where a shape moves its hole: the tile
  // build counts on an element React kept keeping its content.
  const views = node.isPlot && children ? <Content key="content" views={children} /> : null;
  // Whatever draws the node (Wordgard, a React shape or wrapper), its wrappers' props stay off
  // the nodes in its content. Wrappers come and go only with a reconfiguration, which draws the
  // node anew anyway (`wrap`).
  const content =
    views && wrapped ? <NodeRootPropsBoundary key="content">{views}</NodeRootPropsBoundary> : views;
  return renderShape({ node, content, selected: shapeSelected(shape), wrapped }, shape, true, {
    ref: rootRef,
    root: true,
  });
};

// The node wrappers around a drawing, the first outermost.
const wrap = (
  wrappers: NodeWrappers,
  node: Node,
  getPos: () => number,
  drawing: ReactElement | null
): ReactElement | null => {
  const components = wrappers.of(node.type);
  if (!components) return drawing;
  const nodeProps = { node, getPos };
  return components.reduceRight<ReactElement | null>(
    (inner, component) => createElement(component, { nodeProps, children: inner }),
    drawing
  );
};

// Renders when its cell gets a new view, not when its list renders again:
// Wordgard's documents share unchanged nodes between states, and their layouts
// are kept outside redrawn ranges. A class, so a node's listener costs no hook
// state and an update no effect (useSyncExternalStore made Bold all over 5,000
// paragraphs about 15% slower, and held more memory).
export class DefaultNodeView extends Component<Props> {
  // Its node wrappers, a context, so a reconfiguration's render reaches every node.
  static contextType = NodeWrapperContext;
  declare context: ContextType<typeof NodeWrapperContext>;
  // What it drew last, to catch a view its cell got before it listened.
  private drawn: NodeView | null = null;
  private readonly redraw = () => this.forceUpdate();
  // The node's root element, for its wrappers' `getPos`.
  private readonly root: { root: Element | null } = { root: null };
  private readonly nodeRefs: NodeRefs = {
    widgetRef: (dom) => {
      this.root.root = dom;
    },
    rootRef: (dom) => {
      viewRoot(dom);
      this.nodeRefs.widgetRef(dom);
    },
  };
  private readonly getPos = nodePos(this.root, "React");

  shouldComponentUpdate(next: Props) {
    return next.cell != this.props.cell;
  }

  componentDidMount() {
    this.listen();
  }

  componentDidUpdate(prev: Props) {
    if (prev.cell == this.props.cell) return;
    if (prev.cell.listener == this.redraw) prev.cell.listener = null;
    this.listen();
  }

  componentWillUnmount() {
    const { cell } = this.props;
    if (cell.listener == this.redraw) cell.listener = null;
  }

  private listen() {
    const { cell } = this.props;
    cell.listener = this.redraw;
    if (cell.view != this.drawn) this.forceUpdate();
  }

  render() {
    const view = (this.drawn = this.props.cell.view);
    const wrapped = !!this.context.of(view.node.type);
    return wrap(
      this.context,
      view.node,
      this.getPos,
      draw(view, wrapped, this.nodeRefs, this.props.Content)
    );
  }
}
