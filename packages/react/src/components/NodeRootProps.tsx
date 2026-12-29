// Not in react-prosemirror. Stesura's fork drew a node a host schema defined with
// `DerivedSpecView`, which read its extensions' slots: a node wrapper could give such a node its
// attributes. Here a node Wordgard draws (its type's shape, no React shape) gets them from its
// wrappers through this context.
import {
  type CSSProperties,
  type ReactNode,
  createContext,
  createElement,
  useContext,
  useMemo,
} from "react";
import type { Node } from "wordgard/doc";

import { useStyleObject } from "../helpers/attributes.js";
import { cssToStyle, eltProps, reactTagName } from "../helpers/props.js";
import { drawnRoot } from "@stesura/wordgard-view";

/** What node wrappers give the element of a node Wordgard draws. */
export type NodeRootPropsValue = {
  /** Joined with the node's own. */
  readonly className?: string;
  /** Merged over the node's own, its keys winning; an undefined one is left out. */
  readonly style?: CSSProperties;
  /** HTML attributes, over the node's own; an undefined one is left out. */
  readonly attributes?: Readonly<Record<string, string | number | undefined>>;
};

// Keyed by the node's type, not the node: an edit gives the node a new object, and a value that
// changed with it would make React search the whole subtree for consumers on every key (a
// section's body holds the document). Nodes in the content don't see it (`NodeRootPropsBoundary`).
type Scoped = { readonly type: Node.Type; readonly props: NodeRootPropsValue };

export const NodeRootPropsContext = createContext<Scoped | null>(null);

// `outer`'s keys over `inner`'s, an undefined one not counting as given.
const over = <T extends object>(outer: T | undefined, inner: T | undefined): T | undefined => {
  if (!outer || !inner) return outer ?? inner;
  const merged = { ...inner };
  // Left out, not set to undefined: React would empty that part of a shorthand the inner gives.
  for (const key in outer) if (outer[key] !== undefined) merged[key] = outer[key];
  return merged;
};

const merge = (outer: NodeRootPropsValue, inner: NodeRootPropsValue): NodeRootPropsValue => ({
  className: [inner.className, outer.className].filter(Boolean).join(" ") || undefined,
  style: over(outer.style, inner.style),
  attributes: over(outer.attributes, inner.attributes),
});

/**
 * In a node wrapper's component, around its `children`: props for the element of the node it
 * wraps, when Wordgard draws that node (its type's shape): the outermost element of its decorated
 * shape, a `Decoration.Tag.wrapper`'s when one wraps it. Around a React wrapper (`createWrapper`)
 * they go nowhere. A React shape draws its own root and
 * doesn't read them: hand it data through a context of your own. Several wrappers on one node
 * merge theirs, the outer ones' (higher precedence) winning, classes joined. Keep it mounted, with
 * no props when there's nothing to give: rendering it conditionally remounts the node.
 */
export const NodeRootProps = ({
  node,
  children,
  ...props
}: NodeRootPropsValue & { readonly node: Node; readonly children?: ReactNode }) => {
  const outer = useContext(NodeRootPropsContext);
  const { className, style, attributes } = props;
  const { type } = node;
  const own = outer?.type == type ? outer.props : null;
  const value = useMemo(
    () => ({
      type,
      props: own ? merge(own, { className, style, attributes }) : { className, style, attributes },
    }),
    [type, own, className, style, attributes]
  );
  return createElement(NodeRootPropsContext.Provider, { value }, children);
};

/** Around a wrapped node's content: its wrappers' props reach no node in it. */
export const NodeRootPropsBoundary = ({ children }: { readonly children: ReactNode }) =>
  createElement(NodeRootPropsContext.Provider, { value: null }, children);

const rootRef = (ref: ((dom: Element | null) => void) | undefined) => (dom: Element | null) => {
  drawnRoot(dom);
  ref?.(dom);
};

const attributeRecord = (attributes: NonNullable<NodeRootPropsValue["attributes"]>) => {
  const record: Record<string, string> = {};
  for (const [name, value] of Object.entries(attributes))
    if (value !== undefined) record[name] = String(value);
  return record;
};

type DrawnRootProps = {
  readonly node: Node;
  readonly tagName: string;
  /** The element's attributes, as Wordgard's shape gives them. */
  readonly attrs: Record<string, string>;
  readonly elementRef?: (dom: Element | null) => void;
  readonly children: ReactNode[];
};

/** The element of a node Wordgard draws, with what its wrappers give it (`NodeRootProps`). */
export const DrawnRoot = ({ node, tagName, attrs, elementRef, children }: DrawnRootProps) => {
  const scoped = useContext(NodeRootPropsContext);
  const given = scoped?.type == node.type ? scoped.props : null;
  const ref = useMemo(() => rootRef(elementRef), [elementRef]);
  // Wordgard's style is a string, which React can't merge with an object.
  const styled = useStyleObject(!!given?.style);
  const { style: css, ...rest } = attrs;
  const own = eltProps(tagName, styled ? rest : attrs);
  const extra = given?.attributes ? eltProps(tagName, attributeRecord(given.attributes)) : {};
  const className = [own.className, given?.className].filter(Boolean).join(" ") || undefined;
  return createElement(
    reactTagName(tagName),
    {
      ...own,
      ...extra,
      className,
      ...(styled && { style: over(given?.style, cssToStyle(css)) }),
      ref,
      suppressContentEditableWarning: true,
    },
    ...children
  );
};
