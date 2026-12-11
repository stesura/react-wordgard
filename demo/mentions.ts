// What the React, Vue and Svelte demos' MentionMenu read and do: suggestions for a mention. Typing
// `@` and a name lists the matching people; arrows move, Enter or a click inserts, Escape
// dismisses.
import { Leaf, Slice } from "wordgard/doc";
import type { Wordgard } from "wordgard/editor";
import type { GardState } from "wordgard/state";

import { Mention, people } from "./schema.js";

// Where the `@` is and what follows it, as "from:query", so it compares by
// value.
export const trigger = (state: GardState) => {
  if (!state.selection.isCursor) return null;
  const { head } = state.sel;
  const textblock = head.textblockParent;
  if (!textblock || !state.schema.has(Mention)) return null;
  const before = Slice.get(state.doc, textblock.start, head.pos).textContent({ leafText: " " });
  const query = /(?:^|\s)@(\w*)$/.exec(before)?.[1];
  return query == null ? null : `${head.pos - query.length - 1}:${query}`;
};

export const triggerAt = (found: string | null) => (found ? Number(found.split(":")[0]) : null);

// The people whose name has the trigger's query.
export const matchesOf = (found: string | null) => {
  if (!found) return [];
  const query = found.slice(found.indexOf(":") + 1).toLowerCase();
  return Object.entries(people).filter(([, { name }]) => name.toLowerCase().includes(query));
};

// Replaces the `@` and the query with the mention.
export const insertMention = (wg: Wordgard, at: number, id: string) => {
  wg.dispatch({
    changes: { from: at, to: wg.state.selection.from, insert: [Mention.of(id), Leaf.Text.of(" ")] },
    userEvent: "input.mention",
  });
  wg.focus();
};
