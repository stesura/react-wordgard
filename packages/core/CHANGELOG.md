## 0.7.4 (2027-01-02)

The `wordgard` peer also takes Stesura's build of 0.8.0 (`wordgard@npm:@stesura/wordgard@0.8.0-stesura.<n>`), beside 0.8.0 itself.

## 0.7.3 (2027-01-02)

No changes of its own: released with the other packages.

## 0.7.2 (2027-01-01)

- A textblock holding only leaves drawn with `data-zero-width` (a comment's boundaries) keeps its line's height, and a line break followed by them its last line: they no longer count as content for the trailing `<br>`.

## 0.7.1 (2026-12-31)

- `useStopEvent` in a decoration holding another editor (a text box's): the editor around it no longer handles an event the inner one leaves its default. A press on text selected in the inner editor gave the focus to the outer one.

## 0.7.0 (2026-12-29)

No changes of its own: released with the other packages.

## 0.6.5 (2026-12-27)

- `staticCopy` keeps the ids inside an `<svg>`, each copy's its own, renamed with everything in it that names them (its `<style>`, `url(#…)`, `href`, ARIA references): a diagram styled by its id (Mermaid's) drew as black boxes in a copy.

## 0.6.4 (2026-12-23)

- An edit in a long document whose blocks are in wrappers (range wrappers around runs of paragraphs) lays out and builds only the wrappers it touches, as it already did for bare blocks: it walked every block again.
- A key typed at a block-level cursor beside a table (or another shape with an element round its content) no longer leaves a stray letter in that element, nor, where the table ends a component's container, throws and loses the next key.
- A key typed over a selection across blocks (two table cells, two sections a component draws) no longer throws "DOM is missing a node" nor leaves blocks undrawn: the browser no longer joins the blocks itself, as Wordgard already refuses it for deletions.

## 0.6.3 (2026-12-19)

- The editor value's `cleanUp` runs an effect's cleanup now, or after the flush under way, before the effect's next run: both views' `useEditorEffect` use it.

## 0.6.2 (2026-12-19)

No changes of its own: released with the other packages.

## 0.6.1 (2026-12-18)

- In development, a decoration's `getPos()` called while the editor draws (a selector, a `computed`, a render) throws "getPos() called during render": it read the previous build's tiles there, or threw only when the node had no root yet.
- A wrapper or text run keeps its React and Vue key by where it starts, mapped through the changes: a decoration added or removed in a paragraph (a proofreading highlight splitting a styled run) no longer remounts every later sibling, only what it adds.

## 0.6.0 (2026-12-17)

### Breaking changes

The `wordgard` peer is now 0.8.0 exactly, whose change specs no longer combine nested arrays: an array holds precise changes only, and fitted changes or specs of different kinds go in `{ merge: [...] }`.

### Bug fixes

A widget's tile, and text in a node's structure, are flagged uneditable as Wordgard 0.8.0 flags them, so block buffers go beside them as on plain Wordgard.

## 0.5.0 (2026-12-12)

### Breaking changes

`Renderer.settle` is removed: svelte-wordgard, its only user, is discontinued.

## 0.4.9 (2026-12-11)

No changes of its own: released with the other packages.

## 0.4.8 (2026-12-04)

### Bug fixes

A container shape's leading chrome stays before a native widget at its content's start: the build placed the widget's DOM before the chrome while its tiles said after, and React mounting that chrome later put it after the widget, so the next build threw "A … shape's chrome is between its content's nodes".

## 0.4.7 (2026-12-04)

No changes of its own: released with the other packages.

## 0.4.6 (2026-12-01)

No changes of its own: released with the other packages.

## 0.4.5 (2026-11-23)

### Bug fixes

A node wrapper's NodeRootProps (class, style, attributes) survive the user typing inside the node: restoring the DOM after native input no longer resets them to the shape's.

## 0.4.4 (2026-11-21)

### Bug fixes

A widget leaving the start of a block, in the update where that block's own decorations change (a point attribute on it), is no longer drawn twice: the block kept its last layout, the widget included. Seen as a collaborator's caret left behind at the start of the paragraph being typed in.

## 0.4.3 (2026-11-20)

### New features

`batch(wg, change)` runs a change and commits what the editor's components draw from it through its renderer before returning; react-wordgard and vue-wordgard re-export it.

## 0.4.2 (2026-11-20)

### Bug fixes

An editor drawn inside another editor's shape (a sub-editor in an atom's chrome) keeps the user's typing: the outer editor's shape no longer claims the inner editor's DOM changes, which left typed text doubled or threw.

## 0.4.1 (2026-11-19)

### Bug fixes

The published package no longer declares a source export condition pointing at files it doesn't ship.

## 0.4.0 (2026-11-19)

### New features

First release: the part of react-wordgard that doesn't depend on a framework, which react-wordgard and vue-wordgard share.

It isn't meant for apps: its API is what the views need, and changes with them.
