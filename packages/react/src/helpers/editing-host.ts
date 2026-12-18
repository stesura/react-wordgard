/**
 * Hides the editing host from React's commit. Before each commit, React reads the focused element's
 * selection as character offsets when its `contentEditable` is `"true"`, walking every node under it,
 * whatever the commit touched: on a long document, tens of ms for each commit made while the editor
 * has focus (a key's subscribers, a toolbar update). It only uses them to restore the selection of an
 * element the commit took focus from, which Wordgard restores itself on focus. The host reads
 * `"inherit"` instead of `"true"`; its attribute, `isContentEditable` and editing are unchanged.
 */
export const hideFromReactSelection = (dom: HTMLElement) => {
  const view = dom.ownerDocument.defaultView;
  const native =
    view && Object.getOwnPropertyDescriptor(view.HTMLElement.prototype, "contentEditable");
  const get = native?.get;
  const set = native?.set;
  if (!get || !set) return;
  Object.defineProperty(dom, "contentEditable", {
    configurable: true,
    get(this: HTMLElement) {
      const value: unknown = get.call(this);
      return value === "true" ? "inherit" : value;
    },
    set(this: HTMLElement, value: string) {
      set.call(this, value);
    },
  });
};
