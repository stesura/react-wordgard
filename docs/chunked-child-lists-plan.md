# Chunked child lists (React renderer)

Created 2026-12-18, revised the same day after a review (below). Step 1 executed 2026-12-18 (results below); steps 2–4 not. Supersedes
`virtualization-feasibility.md`'s "chunking doesn't help" (lines 53-56), which predates the
measurements below.

## Why

React's cost per update grows with the number of blocks in a list. In React 19 (19.3.1,
`react-dom-client`), every fiber that bails out with no child work runs
`propagateParentContextChanges`, which walks up to the root (`bailoutOnAlreadyFinishedWork`). That
happens on both kinds of update:

- **A keystroke** renders only the edited cell, but each ancestor's children are cloned
  (`cloneChildFibers`) and each cloned sibling bails out: n clones and n walks.
- **Enter, paste or a deleted paragraph** changes the document list's shape: `ChildNodeViews`
  renders again, and each of the n blocks also costs a `createElement`, reconciliation and the
  class component's `shouldComponentUpdate`, before the same bailout and walk.

Measured in Stesura on Facility (a ~200-page contract): about 40 ms of an Enter and 2 ms of a key
in React. **This split is not attributed yet**: if the walks are the same on both, they can't be
40 ms of an Enter. Step 1 profiles it. The walk's length is the tree's depth, so a host that
nests the editor deeper pays more per walk; a portal doesn't change the depth (React walks
fibers, and contexts cross portals).

Goal: an Enter and a key do about n / size + size of that per-block work instead of n.

## Step 1 results (2026-12-18)

Bench additions: `VITE_BENCH_REACT=19` (the `react19` / `react-dom19` aliases, 19.3.1), and two
mounts run only when named: `react-wordgard (200 providers)` (the portal under 200 nested
providers) and `react-wordgard (own root)` (`ReactWordgard.create`); `bench:profile` lists React's
functions. Timings, React 19 production, no plugins, key / Enter in ms:

| Paragraphs | Hosted | 200 providers | Own root | Wordgard |
|---|---|---|---|---|
| 1,500 | 1.5 / 2.9 | 2.7 / 4.2 | 1.4 / 2.5 | 0.9 / 1.5 |
| 5,000 | 6.6 / 11.2 | 11.3 / 15.6 | 7.0 / 11.4 | 3.8 / 5.9 |
| 15,000 | 31.4 / 40.2 | 38.8 / 46.6 | 31.3 / 40.5 | 19.2 / 23.1 |

React 18 shows no depth effect (15,000: 46.5 / 66.1 hosted, 46.3 / 64.3 at 200 providers; that
run read slower throughout, Wordgard included). The CPU profiler inflates the walk several times
(37 ms of `propagateParentContextChanges` a key at 15,000 deep, against +7 ms timed): profiles
attribute, timings measure.

**In the bench, keys and Enters walk alike**: the walk costs the same on both, and only with
depth. What an Enter adds is reconciliation (`reconcileChildrenArray` ~4 ms at 15,000).

**In Stesura (Facility, ~3,530 blocks in one list, ~208 fibers above each)** a key and an Enter
differ, counted through React's DevTools hook (`e2e/perf/.results/lp2/hook-walks.js`, Stesura's
ignored probes) and profiled (`react-profile.mjs`):

- A key re-renders nothing under the document list: ~80 bail-outs, ~3 ms of walk profiled.
- An Enter or a join commits twice: Wordgard's update, then pagination's publish. Each commit
  updates something inside the list (the edited blocks; then the sections' page chrome, `wg-pages`
  inside `<section class="wg-section">`, and the TOC's 106 entries), so React clones all ~3,530
  siblings each time, and each walks ~208 fibers: ~2.1 M fiber steps an Enter, ~30 ms profiled
  (of 220 busy), against ~6,200 and ~4,000 bail-outs per commit.

So the plan's "Why" holds for Stesura's Enter, not for its key, and for a deep host only.
Consequences for the steps:

- Step 2 (the element cache) cuts `createElement` and the class updates, not the walk: a cached
  child still bails out and walks. Its gain on Facility is the small reconciliation share.
- Step 3 (chunking) cuts the walking siblings from ~3,530 to ~120 per commit.
- The own root removes the walk at any depth, in one change, with no remount risk; its cost is
  the host-context bridging below.
- Stesura side, apart from react-wordgard: pagination's publish touching the list is a second full
  walk per Enter; page chrome drawn outside the block list would halve it.

## Design

React only: Vue has no such propagation, and core's layout (`iterDeco`, `keepSame`, cells) stays
as it is.

1. **Only block lists are chunked.** A separate component, `ChunkedChildViews`, chosen statically:
   by `DefaultNodeView` for plots that aren't textblocks or inline, by `MarkView` for block
   wrappers. Textblocks keep `ChildNodeViews` with no hook added (one per paragraph). Text,
   compositions and trailing hacks are then never in a chunked list.
2. **No threshold switch.** Switching from direct children to chunks above a count would remount
   the whole list when crossed (and back on Backspace). Instead, `ChunkedChildViews` always
   renders its first chunk's children inline and only the later chunks as `ChunkView`s, so growth
   never moves an existing child under another component.
3. **The partition lives in the component** (a ref, written in a layout effect): a list of chunks,
   each `{ key, childKeys }`, mapped from what that instance last committed.
   - Not in core's `Layout`: a refused update doesn't restore the layouts (`tile.ts:1522-1526`
     restores cells, `last` and the state only), a wrapper's list has no Layout, and two copies of
     a plot share one, so a copy would get fresh chunk keys and remount.
   - Render stays pure enough: commits are `flushSync`, a refused update never renders
     (`ReactDocTile.ts:137-145`), and the computation depends only on (last committed partition,
     the views).
4. **Assignment in document order.** Walking the new list in order, a kept child stays in its old
   chunk only if that chunk is the current one or a later one; otherwise it's treated as new. A
   new child goes into the current chunk. So a move across chunks (swapping two adjacent blocks)
   remounts the moved block but never draws out of order.
5. **Keys.** `childViewKeys` runs on the whole list before slicing (a slice would change the
   `previous` chain and widget keys). Chunks get `{ view, key }` pairs; `ChunkView`'s memo compares
   both, and for nodes compares `cellOf(view)` rather than the view, so an edited node in a chunk
   renders through its cell without rendering the chunk.
6. **Split and merge.**
   - A chunk over 2 × size splits into chunks of size (a 1,000-block paste splits k ways); the
     first part keeps the chunk's key.
   - A chunk is merged into a neighbour only when their sum is at most 2 × size. Empty chunks are
     dropped.
   - A chunk's key is its first child's key at creation, kept after that.
7. **Size.** Start at 64, tune on the bench.

## Steps

1. **Profile first, on unchanged code, with a production React 19 build.**
   - Self time of `propagateParentContextChanges`, reconciliation and `createElement`, on a key
     and on an Enter, at 1,500 / 5,000 / 15,000 paragraphs.
   - react-wordgard's bench runs React 18, which has no `propagateParentContextChanges`: add a
     React 19 column (keep 18; the peer range is `>=18 <20`).
   - Two depths: the hosted portal under 200 nested providers, and the own-root renderer
     (`ReactDocTile.create`, `ReactDocTile.ts:78-93`) as the zero-depth baseline.
   - In Stesura: `perf:actions` on Facility (typing, Enter middle and end, join).
   - Full bench runs only (filtered runs read higher; see `benchmark-results.md`).
2. **The element cache.** Keep each `<DefaultNodeView>` element per cell
   (`WeakMap<NodeCell, ReactElement>`): an unchanged child keeps
   `pendingProps === memoizedProps` and takes the early bailout, with no `createElement` and no
   class update. About ten lines, no remount risk. Measure it. If Enter then costs about what a
   key does and both are small, stop here.
3. **Chunking** (the design above), then measure with step 1's runs: also a split's remount, a
   large paste, load time, heap, and whole-document formatting as a no-regression check.
4. **Stesura:** rebuild, release, `perf:actions` A/B on Facility, and the pagination e2e suite.

## Tests

Browser tests, as the existing ones:

- growth past one chunk keeps every block's DOM node;
- insert, delete at chunk boundaries; a deletion at a chunk's start keeps the chunk mounted;
- an adjacent swap and a far move across chunks: DOM order equals document order;
- a paste larger than 2 × size; a merge followed by no immediate split;
- unchanged chunks don't render (count renders), on an Enter and on a key;
- the same plot object twice, then an edit in one copy;
- a node-wrapper reconfiguration keeps unwrapped nodes mounted;
- an error-boundary remount, then an update;
- a keyless widget or wrapper first in a chunk whose previous sibling, in the other chunk, is
  deleted;
- native widgets and point widgets at boundaries: same DOM node, connect and disconnect log;
- a React widget's input state and focus kept through an Enter elsewhere;
- a remote insert during a composition in a chunked list;
- undo of a deletion at a boundary; a refused update, then a retry;
- hosted and own-root modes, on React 18 and 19; StrictMode.

## Risks

- A block moved between chunks remounts: its DOM is new (`skippedTile` checks
  `known.dom.parentNode`, `tile.ts:697-700`, so the old element isn't reused; its comment gains
  "moved between chunks"). If it held the selection, Wordgard restores it; test it.
- That native widget DOM is placed again after a remount is untraced: test it.

## Fallback: the document in its own React root

Only if step 1 shows the walk's depth dominates and steps 2-3 leave too much: an option rendering
the document's tiles in their own `createRoot`, with the contexts our shapes need re-provided
inside it. Host contexts (theme, i18n) used by React shapes and widgets must be bridged, and the
two roots commit separately.

## Review (Fable, 2026-12-18)

Go with changes; all taken above:

- The cost split was unproven (keys walk too): "Why" rewritten, profiling first.
- React 18 bench can't see the walks: React 19 column, own-root baseline.
- A threshold switch remounts the list: first chunk inline.
- "A kept child stays in its chunk" broke order on moves: assignment in document order.
- The memo compared views only, while keys can change across chunks: pairs and cells compared.
- The partition can't live in core's Layout (refused updates, wrappers, copies): a ref in a
  component used for block lists only.
- Split and merge were underspecified: k-way split, merge only under 2 × size.
- An element cache may take most of an Enter's cost with no remount risk: step 2.
