// Which views keepSame keeps, matched by the keys their layout gave them (iterDeco's spanKeys): a
// wrapper added before others leaves them theirs.
import { Elt } from "wordgard/doc";
import type { Widget } from "wordgard/editor";

import type { ChildView } from "../decorations/childViews.js";
import { keepSame } from "../decorations/sameViews.js";
import type { RenderStore } from "../renderStore.js";

const store: RenderStore = { keys: new WeakMap(), pending: new Map() };

const text = (value: string, key: string): ChildView => ({ type: "text", text: value, key });

const wrapper = (tag: string, key: string, children: ChildView[], cls?: string): ChildView => ({
  type: "wrapper",
  elt: Elt.mk<Widget | string>(tag, cls ? { class: cls } : {}, [0]),
  spanning: true,
  children,
  key,
});

// a, a strong run, a styled run, a strong run, g: as a highlight on "d"
// splits the styled run.
const before = () => [
  text("a", "a"),
  wrapper("strong", "1", [text("b", "b")]),
  wrapper("span", "2", [text("cde", "c")], "s"),
  wrapper("strong", "3", [text("f", "f")]),
  text("g", "g"),
];

const split = () => [
  text("a", "a"),
  wrapper("strong", "1", [text("b", "b")]),
  wrapper("span", "2", [text("c", "c")], "s"),
  wrapper("mark", "4", [wrapper("span", "5", [text("d", "d")], "s")], "err"),
  wrapper("span", "6", [text("e", "e")], "s"),
  wrapper("strong", "3", [text("f", "f")]),
  text("g", "g"),
];

describe("keepSame", () => {
  it("keeps the views after a wrapper that splits a styled run", () => {
    const old = before();
    const after = split();
    const laid = keepSame(store, old, after);
    expect(laid).toBe(after);
    expect([laid[0], laid[1], laid[5], laid[6]]).toEqual([old[0], old[1], old[3], old[4]]);
    expect(laid[0]).toBe(old[0]);
    expect(laid[1]).toBe(old[1]);
    expect(laid[5]).toBe(old[3]);
    expect(laid[6]).toBe(old[4]);
    // The styled run changed, its key kept: only its text is new.
    expect(laid[2]).not.toBe(old[2]);
  });

  it("keeps the views after a wrapper removed", () => {
    const old = split();
    const after = before();
    const laid = keepSame(store, old, after);
    expect(laid[3]).toBe(old[5]);
    expect(laid[4]).toBe(old[6]);
  });

  it("keeps a list whose wrappers changed attributes only, keyed the same", () => {
    const old = [text("a", "a"), wrapper("mark", "1", [text("b", "b")], "err"), text("c", "c")];
    const after = [
      text("a", "a"),
      wrapper("mark", "1", [text("b", "b")], "err active"),
      text("c", "c"),
    ];
    const laid = keepSame(store, old, after);
    expect(laid[0]).toBe(old[0]);
    expect(laid[2]).toBe(old[2]);
    expect(laid[1]).not.toBe(old[1]);
  });
});
