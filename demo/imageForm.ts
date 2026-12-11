// The demo's image insertion, shared by its React, Vue and Svelte forms: a menu bar button opening a
// form that asks for an image's link and alt text, then inserts it as a block figure, after
// Wordgard's image dialog. The button only toggles a state field: each renderer draws the form.
import { Menu } from "wordgard/command";
import { ChangeSet, type Mark } from "wordgard/doc";
import type { Wordgard } from "wordgard/editor";
import { GardSelection, GardState, Transaction } from "wordgard/state";
import { Figure, ImageAlt } from "wordgard/types";

const setOpen = Transaction.Effect.define<boolean>();

// Closes on any explicit selection change, as Wordgard's dialogs do.
const formOpen = GardState.Field.define({
  create: () => false,
  update: (open, tr) => {
    for (const effect of tr.effects) if (effect.is(setOpen)) return effect.value;
    return tr.selection ? false : open;
  },
});

export const description = "Insert an image";

const button = Menu.Button.define({
  run: (wg) => ({ effects: setOpen.of(!wg.state.field(formOpen)) }),
  active: (state) => state.field(formOpen),
  // Wordgard's image icon.
  label: {
    icon: "M38 34a9 9 0 1 1-19 0 9 9 0 0 1 19 0M9 13A9 9 0 0 0 0 22v56A9 9 0 0 0 9 88h81a9 9 0 0 0 9-9v-56A9 9 0 0 0 91 13zm81 6a3 3 0 0 1 3 3v38l-24-12a3 3 0 0 0-4 1l-23 23-17-11a3 3 0 0 0-4 0L6 75v3L6 78v-56a3 3 0 0 1 3-3z",
  },
  description,
  enable: (state) => !state.readOnly,
  parent: Menu.Group.insert,
});

export const imageForm = [formOpen, button];

export const isFormOpen = (state: GardState) => state.field(formOpen, false) ?? false;

// Under the menu button, read after the update that opened the form. The
// button ends the menu bar: the form hangs leftwards from it.
export const formCoords = (wg: Wordgard, open: boolean) => {
  const anchor = open && wg.dom.querySelector(`[aria-label="${description}"]`);
  if (!anchor) return null;
  const { right, bottom } = anchor.getBoundingClientRect();
  return { left: right + scrollX, top: bottom + scrollY + 4 };
};

export const closeForm = (wg: Wordgard) => {
  wg.dispatch({ effects: setOpen.of(false) });
  wg.focus();
};

const insertFigure = (wg: Wordgard, src: string, alt: string) => {
  const { sel } = wg.state;
  const marks: Mark.Set = alt ? ImageAlt.of(alt).addToSet([]) : [];
  const figure = Figure.of(src, marks);
  const change = { from: sel.from.pos, to: sel.to.pos, insert: [figure], fit: true };
  const pos = ChangeSet.create(wg.state.doc, change).findInserted((tag) => tag == figure);
  wg.dispatch({
    changes: change,
    effects: setOpen.of(false),
    userEvent: "insert.image",
    selection: pos == null ? undefined : GardSelection.node(pos, figure),
  });
  wg.focus();
};

// The form's submit: inserts the figure when it has a link.
export const submitForm = (wg: Wordgard, form: EventTarget | null) => {
  if (!(form instanceof HTMLFormElement)) return;
  const data = new FormData(form);
  const src = String(data.get("src") ?? "").trim();
  if (src) insertFigure(wg, src, String(data.get("alt") ?? "").trim());
};
