# Wordgard, for ProseMirror developers

Read this when you're new to Wordgard or porting ProseMirror code (react-prosemirror apps
included). It covers the model and the traps; for exact signatures, read the typings in
`node_modules/wordgard/dist/*.d.ts`, whose doc comments are Wordgard's reference manual. Wordgard's
own guides: https://wordgard.net/docs/guide/ and, for ProseMirror users,
https://wordgard.net/docs/prosemirror/. Written for Wordgard 0.8.

## Modules

One package, `wordgard`, in submodules:

| Wordgard           | Replaces                                                                            |
| ------------------ | ----------------------------------------------------------------------------------- |
| `wordgard/doc`     | `prosemirror-model`, `prosemirror-transform`                                        |
| `wordgard/state`   | `prosemirror-state`                                                                 |
| `wordgard/editor`  | `prosemirror-view`, `prosemirror-keymap`, `prosemirror-menu`, input rules           |
| `wordgard/command` | `prosemirror-commands`                                                              |
| `wordgard/history` | `prosemirror-history`                                                               |
| `wordgard/collab`  | `prosemirror-collab`                                                                |
| `wordgard/types`   | `prosemirror-schema-basic`, `prosemirror-schema-list`: the node and mark types      |
| `wordgard/schema`  | extensions adding those types with their commands, keys and menus (`basicSchema()`) |

## The document

- **A node is a plot or a leaf.** A `Plot` has content (`plot.content`, an array); a `Leaf` has
  none. Text is a leaf (`Leaf.Text`, its parameter the string), and so is a line break.
- **A tag is a node's type, parameter and marks.** A leaf is its own tag; a plot has one
  (`plot.tag`). Read a parameter as `plot.tag.param` or `leaf.param`, a mark as
  `node.tag.mark(Type)` (the value, or `undefined`).
- **One parameter, no `attrs`.** What identifies a node (a heading's level, an image's `src`) is
  its parameter. Anything else (alignment, size, a callout's kind) is a mark on its tag: a mark
  type with a `target`, added or removed without touching the node.
- **Marks live on tags**, a plot's as a leaf's, and a mark type says which nodes it may go on
  (`target`), not the parent which content it allows.
- **No content expressions.** A plot type says what it holds (`blockContent: Node.Group.Content`,
  or `inlineContent: true`); finer rules go above the document (corrections, `wordgard/state`).
- **Positions count as in ProseMirror**: a character or leaf is 1, a plot 2 plus its content.
  `node.length` is ProseMirror's `nodeSize`; the document's excludes its own tokens.
- **Walking it:** `doc.iterate(from, to, (node, pos, parent, index) => …)` for `descendants` and
  `nodesBetween` (return `false` to skip a node's content), `doc.nodeAt(pos)`, `doc.plotAt(pos)`,
  `doc.resolve(pos)` (a `Pos`, ProseMirror's `ResolvedPos`), `plot.textContent({ blockSeparator })`.
- **Types are objects, not names.** Import them (`Heading`, `Paragraph` from `wordgard/types`) and
  compare with `node.type == Heading`, or `node.tag.is(Heading)` to narrow; names are for JSON and
  debugging. `node.is(T)` works on leaves and tags only: on a plot it is always `false`.
- **`node.tag` is the leaf itself on a leaf**, so `node.tag.param` and `node.tag.mark(T)` read any
  node: no `node instanceof Plot ? node.tag : node`. `node.marks` reads a plot's tag's marks too.
- **Equality is `eq`.** `node.eq(other)` compares type, parameter (by structure), marks and, for a
  plot, content; `Mark.sameSet(a, b)` two mark sets, `mark.eq(other)` two marks. Compare a tag to a
  tag: `plot.tag.eq(plot)` is always `false`.

### Defining types

```ts
import { Leaf, Mark, Node, Plot } from "wordgard/doc";
import { GardState } from "wordgard/state";

// A plot without a parameter: `define` gives its tag.
export const Callout = Plot.define("Callout", {
  blockContent: Node.Group.Content,
  group: Node.Group.Content,
  shape: { element: "aside", selector: "aside.callout", attributes: { class: "callout" } },
});

// Data an editing action changes is a mark on the tag, not a parameter.
export const CalloutKind = Mark.Type.define<string>("CalloutKind", {
  target: Callout,
  validate: "string",
  shape: { attribute: "data-kind", value: 0 },
});

// A leaf with a parameter: `Type.define`, and nodes are `Mention.of(param)`.
export const Mention = Leaf.Type.define<string>("Mention", {
  inline: true,
  validate: "string",
  shape: {
    element: "span",
    selector: "span[data-mention]",
    attributes: (id) => ({ "data-mention": id }),
    readElement: (elt) => elt.getAttribute("data-mention") ?? "",
  },
});

// The schema is assembled from the configuration.
export const schemaPart = GardState.schemaElement.of([Callout, CalloutKind, Mention]);
```

- `Plot.define` / `Leaf.define` / `Mark.define` for types without a parameter;
  `Plot.Type.define<P>` / `Leaf.Type.define<P>` / `Mark.Type.define<P>` with one (`Heading.of(2)`).
- `shape` is both `toDOM` and `parseDOM`: an element (with `selector` and `readElement` for
  parsing) or, for a mark, an attribute merged onto its node's element. A `structure` shape draws
  inner elements; `0` marks where the content goes.
- A mark on a plot's tag stays on both halves when the plot splits (`keepOnSplit`, true by
  default): set it to `false` for data that belongs to one node only (an id).

## Changes

ProseMirror's steps are gone. A transaction is a spec, every position in it counts in the
document before it, and its changes are one `ChangeSet`, which also maps positions. A change is
one of two kinds:

- **Precise**: `{ from, to?, insert? }` (a replacement; no `insert` deletes) or
  `{ from, to?, add | remove: mark }`. Patched in exactly as given; the caller vouches that the
  result is a valid document, and an invalid one throws when the transaction is applied. An array
  groups precise changes into one change set.
- **Fitted**: `{ from, to?, fit: tokens | slice }`, ProseMirror's `replaceRange`: Wordgard makes
  the content fit (a paragraph inserted in a paragraph splits it), leaving the content around it
  alone. It stands on its own, not in an array.

`{ merge: [spec, …] }` combines specs of any kind (fitted changes, arrays, change sets), each
in the original document's positions, by transforming them against each other.
`{ correct: changes }` applies precise changes, then corrects the result as a whole.

```ts
import type { Node } from "wordgard/doc";
import type { Wordgard } from "wordgard/editor";
import { Heading, Strong } from "wordgard/types";

export const examples = (wg: Wordgard, pos: number, node: Node, target: number) => {
  // Precise: insert, mark a range, delete, all in the original document's positions.
  wg.dispatch({
    changes: [
      { from: 1, insert: [node] },
      { from: 8, to: 10, add: Strong },
      { from: 20, to: 30 },
    ],
    selection: { anchor: 2 },
  });
  // A parameter change: replace the node's opening token by one of the same type.
  wg.dispatch({ changes: { from: pos, to: pos + 1, insert: [Heading.of(2)] } });
  // A move: delete the node and insert the same object elsewhere.
  wg.dispatch({
    changes: [
      { from: pos, to: pos + node.length },
      { from: target, insert: [node] },
    ],
  });
  // Fitted: Wordgard makes the node fit where the selection is.
  const { from, to } = wg.state.selection;
  wg.dispatch({ changes: { from, to, fit: [node] } });
  // A fitted change with another change: merge them.
  wg.dispatch({
    changes: {
      merge: [
        { from, to, fit: [node] },
        { from: 8, to: 10, add: Strong },
      ],
    },
  });
  // Replace the selection, all its ranges: a merge of fitted changes.
  wg.dispatch({ changes: wg.state.selection.replaceWith(node) });
};
```

| ProseMirror                                | Wordgard                                                                                                                     |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `tr.insert`, `tr.replaceWith`, `tr.delete` | `changes: { from, to?, insert? }`; `insert` is an array of tokens, patched in as given                                       |
| `tr.replaceRange`, `tr.replaceRangeWith`   | `changes: { from, to?, fit }`; `fit` is a `Slice` or an array of tokens                                                      |
| `tr.replaceSelectionWith`                  | `changes: state.selection.replaceWith(content)`                                                                              |
| `tr.addMark`, `tr.removeMark`              | `{ from, to, add: Mark }`, `{ from, to, remove: Mark }`                                                                      |
| `tr.setNodeMarkup`, `tr.setNodeAttribute`  | a retag (`{ from: pos, to: pos + 1, insert: [Type.of(param)] }`) or a mark on the tag (`{ from: pos, add: Type.of(value) }`) |
| `tr.mapping.map(pos)`                      | `tr.changes.mapPos(pos, assoc?)`                                                                                             |
| `tr.setMeta`                               | `Transaction.Annotation` (about the transaction), `Transaction.Effect` (a change to state, mapped through changes)           |
| `tr.steps`, `tr.docChanged`                | `tr.changes`, `tr.docChanged`                                                                                                |
| `state.apply(tr)`                          | `tr.state` (`state.update(spec)` builds the transaction)                                                                     |
| `Slice` with open depths                   | `Slice`, a flat run of tokens: nodes, `Plot.Tag` (an opening token), `Plot.End`                                              |

## Configuration

- **Extensions, not plugins.** The configuration is a tree of extensions (CodeMirror 6's system):
  facets (`GardState.Facet`), state fields, precedence (`GardState.prec.highest(…)`), and
  compartments (`GardState.Compartment.define()`, `.of(…)`, `.reconfigure(…)` in an effect) or
  `GardState.appendConfig` to change it later.
- **Reading a facet:** `state.facet(SomeFacet)`.
- **Plugin state** is a field: `GardState.Field.define({ create, update: (value, tr) => …, provide })`.
- **Plugin views** are `Wordgard.Plugin.define((wg) => ({ update(update) {}, docUpdate(wg) {} }))`.
- **Props** are facets: `Wordgard.domEventHandler(type, (event, wg) => handled)`,
  `Wordgard.contentAttributes.of({…})`, `Wordgard.updateListener.of((update) => …)`, decorations.
- **Keymaps:** `KeyBinding.of({ key: "Mod-b", run: command })`, each binding an extension.
- **Commands** are `(wg, param) => boolean | Transaction.Spec`, run with
  `Command.dispatch(wg, command, param?)`. `Command.Pure` takes `{ state }` and returns a spec or
  `false`; `Command.bind(command, param)` fixes the parameter for menus and keys;
  `Command.handler(command, other)` lets an extension change what a command does.
- **History:** `history()` from `wordgard/history`, with the `undo` and `redo` commands.
- **HTML and JSON:** `parse(schema, element)` and `serialize(doc).toHTML()` from `wordgard/doc`;
  `node.toJSON()` and `state.schema.nodeFromJSON(json)`. A spec's `doc` may be an HTML string.

## Selection

- `state.selection` (`GardSelection`) holds raw positions (`anchor`, `head`, `from`, `to`,
  `empty`); `state.sel` the resolved ones (`sel.head.parent.node`).
- Set it in a spec, `selection: { anchor, head? }`, or with `GardSelection.node(pos, node)` for a
  node selection.
- A selection may have several ranges (`selection.ranges`): replace it with
  `selection.replaceWith(content)`, which deletes the other ranges too.
- `state.wordAt(pos, bias)` and `state.groupAt(pos)` return a `{ from, to }` range.

## The editor

- **`Wordgard`** is the view. It updates the DOM asynchronously, on the next frame (its _flush_):
  read layout with `coordsAtPos` and the like, which flush first, or after `wg.flush()`. A
  dispatch during the flush throws.
- **It draws its own cursor** and handles selection keys itself; bind commands to them.
- **Decorations** come as point decorations (`Decoration.Point`: widgets, attributes, a node's
  shape or wrapper, at a position), range decorations (`Decoration.Range`: wrappers and attributes
  over a range) and tag decorations (`Decoration.Tag`: for every node of a type, in place of node
  views). Point and range sources are functions of the state called on every update: keep large
  sets in a state field and map them (`set.map(tr.changes)`). `decoratePlots` decorates each plot
  of a type from its own content.
- **No node views.** A node's DOM is its shape; interactive parts are widgets in it, beside its
  content. With react-wordgard or vue-wordgard, a component can be the shape: see `SKILL.md`.

## Traps

- **Don't replace a node to change its data.** `{ from, to, insert: [newNode] }` makes a new node:
  views remount, and history and collaboration see a replacement. Retag or change a mark.
- **Don't carry ProseMirror's `attrs` over as one object parameter.** Split identity (the
  parameter) from data that changes (marks with a `target`).
- **Positions in one spec all count in the original document**: don't adjust the later ones for
  the earlier changes, as with ProseMirror's step-by-step mapping.
- **`insert` doesn't fix up its content.** A block inserted inside a textblock, or a deletion
  cutting through nodes, throws when applied. Where you can't vouch for the result (pasted or
  generated content, a range from the user), use `fit`.
- **An array holds precise changes only.** Fitted changes, change sets and nested arrays go in
  `{ merge: [...] }`.
- **Refer to types by object.** `node.type.name == "heading"` breaks when the name differs and
  can't tell two types with one name apart. Sets of types hold the types (`new Set([Strong, Em])`,
  `set.has(mark.type)`), not their names.
- **`node.is(Heading)` on a plot is `false`**, whatever the plot: `node.type == Heading`, or
  `node.tag.is(Heading)`.
- **Don't compare nodes, tags or marks by their JSON.** `JSON.stringify(a.toJSON()) ==
JSON.stringify(b.toJSON())` is sensitive to key order, drops `undefined` keys and keys marks by
  name; `a.eq(b)`, `Mark.sameSet` and `mark.eq` don't. JSON stays for keys (a `Map`, a diff),
  export and storage.
- **Use the walks Wordgard has** before counting positions by hand: `iterate` (return `false` to
  skip a node's content), `nodeAt`, `resolve` and the `Pos` it returns (`pos.parent`, `index`).
  A mark set has its own operations: `T.isInSet(marks)`, `T.removeFromSet(marks)`,
  `mark.addToSet(marks)`, `mark.isInSet(marks)`.
- **Don't read layout right after `dispatch`** without letting the editor flush; and never
  dispatch from inside an update (a plugin's `update`, a field's `update`).
- **Point and range sources run on every update**: computing a big set there costs every
  keystroke.
- **Drag-and-drop inside the editor rebuilds what it moves from HTML**: moved nodes are new
  objects, and whatever their HTML doesn't carry is lost.
