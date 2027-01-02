## 0.7.4 (2027-01-02)

The `wordgard` peer also takes Stesura's build of 0.8.0 (`wordgard@npm:@stesura/wordgard@0.8.0-stesura.<n>`), beside 0.8.0 itself.

## 0.7.3 (2027-01-02)

- A `v-if` in both the `before` and the `after` slot of a `NodeContent` (or a `DecorationRoot` with `content`) no longer gives Vue two children of one key: it warned "Duplicate keys found during update", and could take one slot's element for the other's.

## 0.7.2 (2027-01-01)

No changes of its own: released with the other packages.

## 0.7.1 (2026-12-31)

- `useStopEvent` in a decoration holding another editor (a text box's): the editor around it no longer handles an event the inner one leaves its default. A press on text selected in the inner editor gave the focus to the outer one (`@stesura/wordgard-view`).

## 0.7.0 (2026-12-29)

No changes of its own: released with the other packages. Its documentation now says which node wrapper's attributes win (the outer one's), and the limits.

## 0.6.5 (2026-12-27)

- `staticCopy` (`@stesura/wordgard-view`) keeps the ids inside an `<svg>`, each copy's its own, renamed with everything in it that names them (its `<style>`, `url(#…)`, `href`, ARIA references): a diagram styled by its id (Mermaid's) drew as black boxes in a copy.

## 0.6.4 (2026-12-23)

- An edit in a long document whose blocks are in wrappers (range wrappers around runs of paragraphs) lays out and builds only the wrappers it touches, as it already did for bare blocks: it walked every block again (`@stesura/wordgard-view`).
- A key typed at a block-level cursor beside a table (or another shape with an element round its content) no longer leaves a stray letter in that element, nor, where the table ends a component's container, throws and loses the next key.
- A key typed over a selection across blocks (two table cells, two sections a component draws) no longer throws "DOM is missing a node" nor leaves blocks undrawn: the browser no longer joins the blocks itself, as Wordgard already refuses it for deletions.

## 0.6.3 (2026-12-19)

- `useEditorEffect`'s cleanup may dispatch: one the editor's flush runs (a component the document draws, unmounted by an edit) waits for the flush, where it threw "Cannot dispatch new updates during the editor flush phase". It still runs before the effect's next run.

## 0.6.2 (2026-12-19)

No changes of its own: released with the other packages.

## 0.6.1 (2026-12-18)

- In development, a decoration's `getPos()` called while the editor draws (a selector, a `computed`, a render) throws "getPos() called during render": it read the previous build's tiles there, or threw only when the node had no root yet.
- A decoration added or removed in a paragraph (a proofreading highlight splitting a styled run) no longer remounts the rest of the paragraph (`@stesura/wordgard-view`'s keys).

## 0.6.0 (2026-12-17)

### Breaking changes

The `wordgard` peer is now 0.8.0 exactly, whose change specs no longer combine nested arrays: an array holds precise changes only, and fitted changes or specs of different kinds go in `{ merge: [...] }`.

### Bug fixes

A non-editable Vue widget's root now gets `contenteditable="false"` unless it's a void element, as Wordgard 0.8.0 draws widgets (0.7.0 did the reverse).

## 0.5.0 (2026-12-12)

### Breaking changes

Wordgard's attributes no longer fall through to a decoration component's root. `DecorationRoot`, or a `NodeContent` drawn as the root, draws them with the component's own attributes winning, as react-wordgard's props do: classes joined, styles merged with the component's keys winning, and the component's value for any other attribute (`undefined` drops one of Wordgard's). Before, Wordgard's won, so a component couldn't override a style property a mark or decoration also set. A root drawn by hand binds the new `useDecorationAttrs()` (without it, it gets none of Wordgard's attributes, as a react-wordgard root drawn by hand that doesn't spread its props); a component filtering `useAttrs()` under `inheritAttrs: false` sets the attributes it drops to `undefined` on its `DecorationRoot` instead.

## 0.4.9 (2026-12-11)

### Bug fixes

A widget, shape, mark or wrapper component that replaces its root element from its own state (a `v-if` at its top, another `:key`) keeps the new root after its parent drew it again (a widget given another value): the root's ref was dropped, so the next flush put the old root back, blurring a field focused in the new one.

## 0.4.8 (2026-12-04)

No changes of its own: released with the other packages.

## 0.4.7 (2026-12-04)

No changes of its own: released with the other packages.

## 0.4.6 (2026-12-01)

No changes of its own: released with the other packages.

## 0.4.5 (2026-11-23)

No changes of its own: released with the other packages.

## 0.4.4 (2026-11-21)

### Bug fixes

A widget leaving the start of a block, in the update where that block's own decorations change (a point attribute on it), is no longer drawn twice: the block kept its last layout, the widget included. Seen as a collaborator's caret left behind at the start of the paragraph being typed in.

## 0.4.3 (2026-11-20)

### New features

`batch(wg, change)` runs a change and draws what the editor's components draw from it at once: a store set in a `wg.scheduleDOMWrite` is in the DOM for the reads after it, where Vue's scheduler would draw it later.

## 0.4.2 (2026-11-20)

### Bug fixes

An editor drawn inside another editor's shape (a sub-editor in an atom's chrome) keeps the user's typing: the outer editor's shape no longer claims the inner editor's DOM changes, which left typed text doubled or threw.

## 0.4.1 (2026-11-19)

### Bug fixes

The published package no longer declares a source export condition pointing at files it doesn't ship.

## 0.4.0 (2026-11-19)

### New features

First release: vue-wordgard draws Wordgard's document with Vue 3.5, in the app's tree, and any decoration that takes a shape, a wrapper or a widget, or a mark's shape, can be a Vue component.

`WordgardEditor` and `WordgardDoc` host the editor in a Vue app; the composables (`useWordgard`, `useEditorState`, `useEditorField`, `useEditorFieldEntry`, `useEditorEffect`, `useEditorLayoutEffect`, `useEditorEventListener`) read and change it from components.

`createShape`, `createWrapper`, `createMarkShape`, `createWidgetType` and `nodeWrapper` make Vue components decorations; `DecorationRoot`, `NodeContent` and `WrappedNode` draw their root, their content and what they wrap, and `useNodePos`, `useIsNodeSelected`, `useSelectNode`, `useStopEvent` and `useIgnoreMutation` work inside them.

`WordgardScope` gives the components in its slot an editor made elsewhere, and the composables under it follow when it changes; `useWordgardRef` is the editor as a ref that follows it.

`WordgardEditor` works in a page rendered on the server: there, and while the page hydrates, it creates no editor and draws nothing, and its slot appears once the page has mounted.

`useMergedDOMRefs`, `staticCopy` and `isTrailingBreak` work as in react-wordgard.
