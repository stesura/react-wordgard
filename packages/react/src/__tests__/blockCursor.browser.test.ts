// Typing at a gap cursor should insert a paragraph there. Beside an editable block, Chromium and
// WebKit don't reliably, on plain Wordgard too (Wordgard issue #108, open entry 5): too unsteady
// for `it.fails`, so asserted in Firefox only. Between uneditable ones, Wordgard's block buffers
// (since 0.7.0) keep the browsers editing.
import { Wordgard } from "wordgard/editor";
import { basicSchema, codeBlock, figure } from "wordgard/schema";
import { server, userEvent } from "vitest/browser";

import { ReactWordgard } from "../ReactWordgard.js";

const src = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg"/>');

const cases = [
  {
    name: "between two code blocks",
    doc: "<p>before</p><pre>one</pre><pre>two</pre><p>after</p>",
    typed: "before|one|h|two|after",
    everywhere: false,
  },
  {
    name: "after a code block ending the document",
    doc: "<p>before</p><pre>one</pre>",
    typed: "before|one|h",
    everywhere: false,
  },
  {
    name: "between a code block and a figure",
    doc: `<p>before</p><pre>one</pre><figure><img src="${src}"></figure><p>after</p>`,
    typed: "before|one|h|after",
    everywhere: false,
  },
  {
    name: "between two figures",
    doc: `<p>before</p><figure><img src="${src}"></figure><figure><img src="${src}"></figure><p>after</p>`,
    typed: "before|h|after",
    everywhere: true,
  },
];

const editors = { Wordgard, ReactWordgard };

const works = server.browser == "firefox";

describe("typing at a block-level cursor", () => {
  for (const [editor, Editor] of Object.entries(editors)) {
    for (const { name, doc, typed, everywhere } of cases) {
      it.skipIf(!works && !everywhere)(`inserts a paragraph ${name}, on ${editor}`, async () => {
        const wg = Editor.create({
          parent: document.body,
          doc,
          config: [basicSchema(), codeBlock(), figure()],
        });
        try {
          const [first, second] = wg.state.doc.content;
          const gap = (first?.length ?? 0) + (second?.length ?? 0);
          wg.focus();
          wg.dispatch({ selection: { anchor: gap } });
          expect(wg.state.sel.head.parent.node).toBe(wg.state.doc);

          await userEvent.keyboard("h");
          await new Promise(requestAnimationFrame);

          expect(wg.state.doc.textContent({ blockSeparator: "|" })).toBe(typed);
        } finally {
          wg.dom.remove();
        }
      });
    }
  }
});
