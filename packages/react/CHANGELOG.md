## 0.7.4 (2027-01-02)

The `wordgard` peer also takes Stesura's build of 0.8.0 (`wordgard@npm:@stesura/wordgard@0.8.0-stesura.<n>`), beside 0.8.0 itself.

## 0.7.3 (2027-01-02)

No changes of its own: released with the other packages.

## 0.7.2 (2027-01-01)

No changes of its own: released with the other packages.

## 0.7.1 (2026-12-31)

- `useStopEvent` in a decoration holding another editor (a text box's): the editor around it no longer handles an event the inner one leaves its default. A press on text selected in the inner editor gave the focus to the outer one (`@stesura/wordgard-view`).

## 0.7.0 (2026-12-29)

### Breaking changes

When several node wrappers give a node Wordgard draws the same attribute or style property (`NodeRootProps`), the outer one's (highest precedence) now wins, as in vue-wordgard: it was the inner one's.

Their classes are joined the inner wrapper's first.

### Bug fixes

An `undefined` style property in `NodeRootProps` no longer erases the node's own, nor another wrapper's.

## 0.6.5 (2026-12-27)

- `staticCopy` (`@stesura/wordgard-view`) keeps the ids inside an `<svg>`, each copy's its own, renamed with everything in it that names them (its `<style>`, `url(#…)`, `href`, ARIA references): a diagram styled by its id (Mermaid's) drew as black boxes in a copy.

## 0.6.4 (2026-12-23)

- An edit in a long document whose blocks are in wrappers (range wrappers around runs of paragraphs) lays out and builds only the wrappers it touches, as it already did for bare blocks: it walked every block again (`@stesura/wordgard-view`).
- A key typed at a block-level cursor beside a table (or another shape with an element round its content) no longer leaves a stray letter in that element, nor, where the table ends a component's container, throws and loses the next key.
- A key typed over a selection across blocks (two table cells, two sections a component draws) no longer throws "DOM is missing a node" nor leaves blocks undrawn: the browser no longer joins the blocks itself, as Wordgard already refuses it for deletions.

## 0.6.3 (2026-12-19)

- `useEditorEffect`'s cleanup may dispatch: one a commit inside the editor's flush runs (a component a store change unmounts) waits for the flush, where it threw "Cannot dispatch new updates during the editor flush phase". It still runs before the effect's next run.

## 0.6.2 (2026-12-19)

No changes of its own: released with the other packages.

## 0.6.1 (2026-12-18)

- In development, a decoration's `getPos()` called while the editor draws (a selector, a `computed`, a render) throws "getPos() called during render": it read the previous build's tiles there, or threw only when the node had no root yet.
- A decoration added or removed in a paragraph (a proofreading highlight splitting a styled run) no longer remounts the rest of the paragraph (`@stesura/wordgard-view`'s keys).
- React no longer walks the whole editor on every commit while it has focus: the editing host hides its `contentEditable` from React's selection read.

## 0.6.0 (2026-12-17)

### Breaking changes

The `wordgard` peer is now 0.8.0 exactly, whose change specs no longer combine nested arrays: an array holds precise changes only, and fitted changes or specs of different kinds go in `{ merge: [...] }`.

### Bug fixes

A non-editable React widget's root now gets `contenteditable="false"` unless it's a void element, as Wordgard 0.8.0 draws widgets (0.7.0 did the reverse).

## 0.5.0 (2026-12-12)

No changes of its own: released with the other packages.

## 0.4.9 (2026-12-11)

No changes of its own: released with the other packages.

## 0.4.8 (2026-12-04)

No changes of its own: released with the other packages.

## 0.4.7 (2026-12-04)

No changes of its own: released with the other packages.

## 0.4.6 (2026-12-01)

### Bug fixes

Typing in a node whose wrapper gives it `NodeRootProps` no longer makes React search everything below that wrapper for the context's readers, on every key: the context's value no longer changes with the node. On a 350-page document wrapped as one section, the search was about a sixth of a key's cost.

## 0.4.5 (2026-11-23)

No changes of its own: released with the other packages.

## 0.4.4 (2026-11-21)

### Bug fixes

A widget leaving the start of a block, in the update where that block's own decorations change (a point attribute on it), is no longer drawn twice: the block kept its last layout, the widget included. Seen as a collaborator's caret left behind at the start of the paragraph being typed in.

## 0.4.3 (2026-11-20)

### New features

`batch(wg, change)` runs a change and commits what the editor's components draw from it at once, for a layout engine scheduling its own DOM writes.

## 0.4.2 (2026-11-20)

### Bug fixes

An editor drawn inside another editor's shape (a sub-editor in an atom's chrome) keeps the user's typing: the outer editor's shape no longer claims the inner editor's DOM changes, which left typed text doubled or threw.

## 0.4.1 (2026-11-19)

### Bug fixes

The published package no longer declares a source export condition pointing at files it doesn't ship.

## 0.4.0 (2026-11-19)

### Breaking changes

The attribute registering a React shape, wrapper or mark on its `Elt` is now `data-wg-component`, where it was `data-wg-react`: it shows only where Wordgard draws or serializes that `Elt` without react-wordgard.

### New features

`WordgardEditor` works in a page rendered on the server: there, and while the page hydrates, it creates no editor and draws nothing, and its children appear once the page has hydrated.

`useHydrated` tells a component which side of hydration it draws on.

react-wordgard's framework-free part is now a package of its own, `@stesura/wordgard-view`, which react-wordgard depends on at its exact version and vue-wordgard shares; apps don't import it.

### Bug fixes

A `useEditorEffect` cleaned up while the editor runs its effects (by a flush an earlier effect forced) no longer runs once more.

A React shape, wrapper, mark or widget whose component replaces its root element from its own state (another `key`) keeps the editor working: its tiles are rebuilt over the new root, where the next update threw.

An element a React shape or wrapper draws beside its content, made uneditable as chrome, is editable again once the component moves its content, or what it wraps, into it.

## 0.3.0 (2026-11-11)

### Breaking changes

react-wordgard now draws for `wordgard` 0.7.0, and its peer dependency is `0.7.0` exactly, where it allowed `~0.6.2`: react-wordgard uses Wordgard's internals, which any release can change.

A non-editable widget's root, React's or not, gets `contenteditable="false"` only when it's a void element (`img`, `br`, `hr`, `input`, `wbr`), as Wordgard 0.7.0 draws widgets. A React widget drawing a node with attributes (a selected one, say) still gets it, as Wordgard makes the element it wraps such a widget in uneditable. Wordgard still keeps the others from being edited; set the attribute yourself where a style or a script reads it.

### New features

`nodeWrapper(NodeType, component)` puts a component around every node of a type that renders no element of its own: its `children` is the node's drawing. It hands the node's shape data through a context and re-renders on its own without drawing the node again, where `createWrapper` draws an element. A reconfiguration that changes the wrappers draws the whole document again; one giving them again unchanged does nothing. Text can't be wrapped.

`nodeWrapper` also takes a function picking node types, asked once per type: a fallback wrapper for every block type an extension has no wrapper of its own for. `NodeRootProps`, in a node wrapper, gives the element of a node Wordgard draws a class, a style and attributes; a React shape draws its own root and ignores them.

`isTrailingBreak(dom)` tells the `<br>` Wordgard ends a textblock with from a line break's, which Wordgard draws the same.

`staticCopy(dom)` copies what an editor drew, to lay out as it does elsewhere: without ids or the editor's own attributes, its trailing breaks classed `wg-trailing-break`.

### Bug fixes

An uneditable block at the start or end of a block's content, or next to another, gets an `<img class="wg-blockBuffer">` beside it, as in Wordgard 0.7.0, so Chrome and Safari keep editing when the cursor lands there.

An inline atom no longer has a buffer image after it, and buffer images have an empty `alt`, as in Wordgard 0.7.0.

A point decoration's shape keeps the attributes and wrappers of the node's marks and of tag and range decorations.

A non-editable React widget's root that Wordgard makes uneditable is drawn with `contenteditable="false"` from the start, before React puts it in the page. It was set afterwards, and on a page with some `:has()` rules (Tailwind's `group-has-*` classes) Chromium then rechecked the whole document's style for each widget: a 350-page document with thousands of list labels took six minutes to load into a live editor, and now takes five seconds.

A React shape, wrapper, mark or widget drawn again with the same attributes keeps its `DecorationRoot`'s context value. A node whose attributes come from a decoration got a new value each time something inside it changed, and React then rendered every `DecorationRoot` inside it: on React 19, a key typed in a section drawn by a React shape cost every paragraph in it.

A React shape that moves its content to another element while the editor updates (from the editor's state, or its node's) gets its content's tiles over the new elements. They stayed over the ones React removed, so the selection and coordinates inside it were wrong.

After a component threw while rendering, the next update draws the document again. It threw in turn ("must draw a DecorationRoot"), and the editor stayed broken. An error thrown when only the selection moved now comes out of the flush, as one thrown in any other update.

A reconfiguration giving a node wrapper to an atom directly in the document (a horizontal rule), or taking it away, no longer throws "React's DOM is missing a node".

A `DecorationRoot`, or a node given props by `NodeRootProps`, keeps Wordgard's own style when its component stops passing a `style`. On React 18 the properties the two shared were cleared: a centred paragraph lost its alignment.

## 0.2.2 (2026-11-07)

### New features

`useEditorField(field, select?, isEqual?)` reads a state field or derived field, and `useEditorFieldEntry(field, key)` one entry of a field holding a `Map`. The editor's store compares each subscribed field once per flush and tells only its subscribers, so a component reading a field doesn't run anything on a flush that leaves the field as it was, where `useEditorStateSelector` reruns every selector on every flush. Both follow a `WordgardScope` to another editor.

### Bug fixes

SVG and MathML in shapes and decorations, such as the handle Wordgard's `imageResizing()` draws on an image, render in their namespace, with no React warnings: `svg:path` was drawn as an unknown `<svg:path>` element, `stroke-width` wasn't passed as `strokeWidth`, and a `style` attribute on them was dropped. A node type's shape can now hold SVG or MathML inside an `svg:svg` or `math:math` element.

## 0.2.1 (2026-11-05)

### New features

The package's entry point is marked `"use client"`, so frameworks with React Server Components treat it as client code.

## 0.2.0 (2026-11-05)

### New features

`WordgardScope` gives the components it holds an editor another `WordgardEditor` made, in place of the one around them: a toolbar acting on whichever of a page's editors has focus. Its hooks follow when the editor changes, and `useEditorEffect` runs again for a new editor.

## 0.1.0 (2026-11-03)

### New features

First release: React draws Wordgard's documents inside Wordgard's own update, in the app's React tree, and Wordgard keeps handling input, selection, composition and decorations.

Requires `wordgard` ~0.6.2 and React 18 or 19.

`WordgardEditor` creates an editor and provides it to its children; `WordgardDoc` puts it in the page and renders its document through a portal, so the app's contexts reach what it draws.

`createShape` makes a node's shape (`Decoration.Tag.shape`) a React component that renders the node's content as `children` and may change the elements around it on its own; its root is the node type's own outer element, and `shape.of(element, { atom? })` gives one for `Decoration.Point.shape` or another root.

A React shape can draw an atom (an image, a mention, a plot drawn as one), its component getting the node and its attributes, everything it draws chrome.

`createWrapper` does the same for `Decoration.Tag.wrapper` and `Decoration.Point.wrapper`, and `createMarkShape` for a mark's shape (`Decoration.Mark.shape`, or a mark type's own), each taking the component and an `element` for its root.

`createWidgetType` defines a Wordgard widget type drawn by a React component, usable wherever Wordgard takes a widget, its value and element types inferred from the component.

`DecorationRoot` draws the root of a React shape, wrapper, mark or widget: the tag its decoration says, Wordgard's attributes and the root's ref, merged with the component's own props, with no `forwardRef` needed on React 18.

A component can draw its root by hand instead, from the ref and Wordgard's attributes it gets as props, its style as an object to merge with its own.

`createShape`, `createWrapper` and `createMarkShape` give the same value for the same component (and `element`).

A component keeps its state through a mark change on its node, a retag of the node's opening token, and a move within its parent (the same node object deleted and inserted in one transaction); replacing the node, changing its type or moving it to another parent remounts it.

`useWordgard`, `useEditorState` and `useEditorStateSelector` read the editor and its state as of its last update.

`useEditorEffect` runs after the editor's update; `useEditorLayoutEffect` reads and writes within it, on the same paint as the document, a read returning `undefined` skipping its write; `useEditorEventCallback` gives a stable callback getting the editor.

`useEditorEventListener` handles the editor's DOM events before Wordgard's own handlers and keymaps.

`useNodePos`, `useStopEvent`, `useIgnoreMutation`, `useIsNodeSelected`, `useSelectNode` and `useMergedDOMRefs` give React decorations what react-prosemirror's node views had; `useStopEvent` is asked for events in a decoration's chrome, on its own elements and in React widgets, never in its content.

The package ships a skill for AI coding agents, `skills/react-wordgard/SKILL.md`, on building editors with Wordgard and react-wordgard, with a reference on Wordgard's model for ProseMirror developers.
