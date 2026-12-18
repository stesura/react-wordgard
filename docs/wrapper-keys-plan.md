# Wrapper keys: a decoration added in a block remounts the rest of it

Created 2026-12-18, revised the same day after a review (below). Proposed, not started.

## Why

`childViewKeys` (`packages/core/src/reactKeys.ts:181-226`) keys a node's views:
- A node view by its key (ReactKeys).
- A widget by the sibling on its side, plus its type.
- A text run, a wrapper (a mark's element, or a range decoration's), a buffer and the trailing
  hack by a chain of the views before them: `${previous}>text`, `${previous}>wrapper`
  (`:196-204`).

The chain keeps a text run's DOM node while its start changes, so typing keeps the text node the
caret and a composition sit in (`:170-172`).

When a wrapper or text run is added before others and the **sequence of view types changes**
(`T W T` becomes `T W W T`), the later keys shift onto views of another type. React then deletes
and remounts every later sibling: a wrapper meets a text run's old key, or a tag meets another
tag. An insertion that keeps the type pattern (`T W T W` becoming `T W T W T W`) only re-renders
in place and mounts the tail. Highlights usually break the pattern:
- They land at a mark's edge, or beside another wrapper.
- Or they land inside a styled run, which they split: text attributes become spanning wrappers,
  innermost (`iterDeco.ts:238-250`), and `openWrapper` merges only adjacent equal ones
  (`:36-54`). So `[W(style)]` becomes `[W(style), W(err), W(style)]`.

Measured in Stesura (Facility, ~3,600 blocks, React 19 production; Stesura's
`e2e/perf/.results/lp2/hook-remount.js`, `remount-trusted.mjs`):

- On a long document, proofreading's results land in batches while the spinner runs, each adding
  spelling-error wrappers in 50–120 blocks.
- Each batch made React delete 1,000–1,900 subtrees and mount 1,400–1,900 (up to ~9,500 fibers)
  in about 100 blocks.
- Same component types under shifted keys: lost `>text>wrapper>text>wrapper>text>wrapper`, gained
  `>text>wrapper>wrapper>text>wrapper>text…`.
- The `removeChild` calls alone took 17–60 ms per batch; the mounting wasn't timed.
- Any wrapper added or removed can do it: search results, comment and track-change highlights,
  lint marks, a bold run starting earlier.

`docs/executed/porting-gaps-plan.md:184-186` predicted this for a node inside a wrapper, without
testing it. Nothing else forces these remounts: the `ChildNodeViews` and `MarkView` memos compare
`shapeOf`, and `keepSame` matches by the same keys.

**What a wrapper's key must not include:** its attributes. Today an attribute-only change keeps
the key: `MarkView`'s memo fails on `elt.eq` (`packages/react/src/components/marks/MarkView.tsx:33`),
the same tag re-renders, and React patches the attributes. `keepSame` keeps a changed wrapper's
children (`decorations/sameViews.ts:95-101`). A comment highlight turning active, or the current
search match, must stay a patch.

**What reads the keys:**
- React's `ChildNodeViews` (`packages/react/src/components/ChildNodeViews.tsx:25`) and Vue's
  (`packages/vue/src/components/ChildNodeViews.ts:18`, which also patches on the same tag and key,
  `vue/.../marks/MarkView.ts:20`).
- `keepSame` (`sameViews.ts:83,89`).
- The tiles: `addChildTiles` records text and wrapper keys for compositions (`tile.ts:628, 671-672,
  713`; `composition.ts:87,128`). They hold keys opaquely, and no test hard-codes `>text` or
  `>wrapper` (grepped).
- Each wrapper's children get their own `childViewKeys` call, so a scheme composes per level.
- `childViewKeys` runs up to four times per changed list (`keepSame` twice, render, tiles), so its
  per-view cost counts four times.

## Goal

Adding or removing a wrapper or a text run mounts that view only. Siblings after it keep their
components, and at most re-render in place. Attribute changes stay patches. Typing keeps its text
node, and compositions are untouched.

## Steps

1. **Tests first** (`packages/react/src/__tests__/reactKeys.browser.test.tsx`, the Vue twin for
   each, and a `keepSame` unit test in core). Each counts component mounts and DOM node identities,
   and treats React's duplicate-key warning as a failure. Cases that break the type pattern,
   which fail today:
   - a range decoration added at a mark's edge, adjacent to another wrapper, and inside a styled
     or bold run (splitting it), then removed;
   - an inline node view inside and after the shifted wrappers;
   - a widget beside a wrapper.

   Guards:
   - two identical highlights, a third inserted before them;
   - an attribute-only change on the wrapper holding the caret: no remount, selection kept;
   - typing in the first run;
   - a decoration landing *during* a composition, before and after it, with equal wrappers around
     it;
   - `keepSame`: which view objects it keeps.
2. **Keys** (`childViewKeys`, shared by React and Vue). Two designs, in order:
   - **A. Tag and ordinal.**
     - A wrapper is keyed `w:<tag>[:<mark type>]#<n>`: the tag, the mark type for a component mark
       (`ReactMarkView` against a plain element), and its ordinal among keys equal to it in the list.
     - The ordinal is counted per key string, and fixed keys (a composition's wrappers) take their
       place in that count. That gives uniqueness, which `taken` alone doesn't: it holds only fixed
       keys (`reactKeys.ts:184-188`).
     - A text run, a buffer and the trailing hack chain from the nearest earlier sibling with a
       stable key (a node, a wrapper, a composition): `${anchor}>text`.
     - Cheap: no hashing.
     - Its limit: inserting an equal wrapper before others shifts their ordinals. Their components
       are kept and their text re-renders in place, so DOM identity slides down the run of equal
       wrappers, and an inline node inside a shifted wrapper still remounts.
   - **B. Mapped positions,** as `pointKeys` does for widgets (`iterDeco.ts:153-185`). A wrapper
     takes the key of the old wrapper with the same tag at its position mapped through the
     changes, else a fresh key. No slide. It needs the old layout, which a fresh layout lacks:
     fresh keys there, as today.

   Build A. Go on to B only if step 1's identity assertions or the bench show the slide costs.
3. **Consumers:** the core and React suites run unchanged (`keepSame`, tiles, compositions). Check
   that a composition's recorded wrapper key keeps its place: an equal wrapper landing before it
   during IME must not take its key and push the composition's neighbour to a `+` suffix.
4. **Bench:** `npm run bench`, with no regression on typing, Enter or bold all. Add a step that
   adds one decoration per paragraph and counts mounts.
5. **Stesura:**
   - Link the build (`npm run link:react-wordgard`) and re-run `remount-trusted.mjs` on Facility.
     Expect a burst's ~1,500 remount roots to fall to about the number of highlights added.
   - Then the `perf:actions` A/B with proofreading on (the owner plugs in first).
6. Changelog entry under `## Unreleased`.

## Risks

- **A's slide is a real cost,** not an edge: highlights split styled runs, so equal wrappers
  follow one another. Each later one re-renders with the text of the one before. That is far
  cheaper than a remount, but not free. B removes it.
- **A composition** keeps its recorded key, and the ordinal count must count it in place (step 3).
- **A component mark's type** belongs in the key: switching between `ReactMarkView` and a plain
  element is a type change, which remounts anyway.

## Review (Fable, 2026-12-18)

Go with changes; all taken above:

- Attributes in the key would have turned attribute patches into remounts (an active comment, the
  current search match): the key is now the tag only.
- The ordinal shifts in the normal case, because highlights split styled runs: the Goal is
  restated, and B (mapped positions, as `pointKeys`) is weighed.
- The diagnosis is right only for insertions that break the type pattern: "Why" is restated, and
  step 1 lists the pattern-breaking cases.
- Uniqueness: the ordinal is per key string, and fixed keys count.
- Compositions: test a decoration landing during one, not after.
- Buffers and the trailing hack follow the text rule.
- "Restart the chain at each wrapper" was worse than tag and ordinal at the same cost: dropped.
- Tests added: an attribute patch under the caret, equal highlights, the nested level, inline
  nodes, widgets, `keepSame`'s kept views, duplicate keys, the Vue twin.
