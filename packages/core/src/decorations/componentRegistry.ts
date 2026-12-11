// What every renderer's createShape, createWrapper and createMarkShape keep: the definition (`define`,
// one of defineShape, defineWrapper, defineMarkShape) each component got, and what draws it by the
// definition's id, which Wordgard's copies of the element carry.
import type { Elt } from "wordgard/doc";

import { idOf } from "./shapeType.js";

export const componentRegistry = <Defined extends { readonly id: string }, Draw>(
  define: () => Defined,
  // What the error says an element isn't: "React shape".
  what: string
) => {
  const draws = new Map<string, Draw>();
  // By component: registering one again gives the same definition, so
  // Wordgard sees no configuration change and the registry doesn't grow.
  const defined = new WeakMap<object, Defined>();
  return {
    register: (component: object, draw: Draw): Defined => {
      let found = defined.get(component);
      if (!found) {
        found = define();
        draws.set(found.id, draw);
        defined.set(component, found);
      }
      return found;
    },
    drawOf: (elt: Elt<unknown>): Draw => {
      const draw = draws.get(idOf(elt) ?? "");
      if (draw === undefined) throw new Error(`Not a ${what}`);
      return draw;
    },
  };
};
