// Split from DecorationContext.ts, without React: each React decoration's handlers (its position,
// useStopEvent's and useIgnoreMutation's), by root element, and the questions the doc tile and the
// DOM observer ask them. Replaces react-prosemirror's StopEventContext and IgnoreMutationContext.
export type DecorationHandlers = {
  readonly getPos: () => number;
  readonly stopEvent: Set<(event: Event) => boolean>;
  readonly ignoreMutation: Set<(record: MutationRecord) => boolean>;
};

export const createDecorationHandlers = (getPos: () => number): DecorationHandlers => ({
  getPos,
  stopEvent: new Set(),
  ignoreMutation: new Set(),
});

// The handlers of the decorations whose root elements they are.
const roots = new WeakMap<Element, DecorationHandlers>();

export const decorationRoot = (handlers: DecorationHandlers) => (dom: Element | null) => {
  if (dom) roots.set(dom, handlers);
};

// Whether a decoration around `node`, innermost first, says yes. Only in
// `node`'s own editor: one nested in a decoration isn't its.
const someAround = (node: Node | null, says: (handlers: DecorationHandlers) => boolean) => {
  for (let cur = node; cur && !cur.wgTile?.isDoc; cur = cur.parentNode) {
    const handlers = cur instanceof Element ? roots.get(cur) : undefined;
    if (handlers && says(handlers)) return true;
  }
  return false;
};

// Where the event is for the editor asking, whose content element listens (`currentTarget`): the
// element holding the editor nested in it that the target is in, else the target.
const targetInAsker = ({ target, currentTarget }: Event): Node | null => {
  if (!(target instanceof Node)) return null;
  let found: Node | null = target;
  if (!(currentTarget instanceof Element) || !currentTarget.contains(target)) return found;
  for (let cur: Node | null = target; cur && cur != currentTarget; cur = cur.parentNode)
    if (cur.wgTile?.isDoc) found = cur.parentNode;
  return found;
};

// Whether a decoration around the event's target stops it (useStopEvent). An event in an editor
// nested in a decoration is asked about by both: by each of its own decorations.
export const stopsEvent = (event: Event) =>
  someAround(targetInAsker(event), ({ stopEvent }) => [...stopEvent].some((stop) => stop(event)));

// Whether a decoration around the record's target claims it (useIgnoreMutation).
export const ignoresMutation = (record: MutationRecord) =>
  someAround(record.target, ({ ignoreMutation }) =>
    [...ignoreMutation].some((ignore) => ignore(record))
  );
