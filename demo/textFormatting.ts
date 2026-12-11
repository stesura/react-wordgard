// The text menu's buttons and what they read, shared by the React, Vue and Svelte demos' TextMenu:
// a floating formatting toolbar over a text selection, after Stesura's text menu, simplified:
// marks only.
import { Command, canAddMarkInRange, toggleMark } from "wordgard/command";
import type { Mark } from "wordgard/doc";
import type { Wordgard } from "wordgard/editor";
import { link } from "wordgard/schema";
import { GardSelection, type GardState } from "wordgard/state";
import {
  BackgroundColor,
  Code,
  Emphasis,
  Link,
  Strikethrough,
  Strong,
  Underline,
} from "wordgard/types";

export const buttons: { label: string; title: string; mark: Mark }[] = [
  { label: "B", title: "Bold", mark: Strong },
  { label: "I", title: "Italic", mark: Emphasis },
  { label: "U", title: "Underline", mark: Underline },
  { label: "S", title: "Strikethrough", mark: Strikethrough },
  { label: "</>", title: "Code", mark: Code },
  { label: "H", title: "Highlight", mark: BackgroundColor.of("#fde68a") },
];

// As Wordgard's mark buttons: active when no selected text could take it.
export const isActive = (state: GardState, mark: Mark) =>
  !state.selection.ranges.some((r) => canAddMarkInRange(state.doc, r.from, r.to, mark));

export const hasLink = (state: GardState) => {
  let found = false;
  for (const { from, to } of state.selection.ranges)
    state.doc.iterate(from, to, (node) => {
      if (Link.isInSet(node.marks)) found = true;
      return !found;
    });
  return found;
};

// Where the menu floats: a text selection's start, none for a cursor or a
// node selection.
export const menuFrom = ({ selection }: GardState) =>
  selection.empty || selection instanceof GardSelection.Node ? null : selection.from;

export const toggle = (wg: Wordgard, mark: Mark) => Command.dispatch(wg, toggleMark, mark);

export const toggleLink = (wg: Wordgard) => Command.dispatch(wg, link.button.run);
