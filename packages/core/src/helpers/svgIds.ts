// An SVG names its own parts by id (`url(#arrow)`, a `<style>`'s `#chart .node`), and `url(#…)`
// finds the document's first: with the original's ids, a copy would draw with the original's parts,
// or with none where that isn't drawn.

let copies = 0;

const URL_REFERENCE = /url\(\s*(["']?)#([^"')\s]+)\1\s*\)/g;
const HREFS = new Set(["href", "xlink:href"]);
const ID_LISTS = new Set([
  "aria-labelledby",
  "aria-describedby",
  "aria-controls",
  "aria-details",
  "aria-owns",
]);
const CSS_ID = /#((?:\\.|[\w-]|\P{ASCII})+)/gu;

type Rename = (id: string) => string | undefined;

const renameUrls = (value: string, rename: Rename): string =>
  value.replaceAll(URL_REFERENCE, (match, _quote, id: string) => {
    const to = rename(id);
    return to == null ? match : `url(#${to})`;
  });

const renameReferences = (element: Element, rename: Rename) => {
  for (const { name, value } of [...element.attributes]) {
    let next = value;
    if (HREFS.has(name)) {
      const to = value.startsWith("#") ? rename(value.slice(1)) : undefined;
      if (to != null) next = `#${to}`;
    } else if (ID_LISTS.has(name)) {
      next = value
        .split(/\s+/)
        .map((id) => rename(id) ?? id)
        .join(" ");
    } else if (value.includes("url(")) next = renameUrls(value, rename);
    if (next != value) element.setAttribute(name, next);
  }
};

/** A sheet's `#id` selectors and `url(#id)`s; a colour (`#fff`) is no id of the SVG's. */
const renameInSheet = (css: string, prefix: string, names: ReadonlyMap<string, string>): string =>
  css.replaceAll(CSS_ID, (match, escaped: string) =>
    names.has(escaped.replaceAll(/\\(.)/g, "$1")) ? `#${prefix}${escaped}` : match
  );

/**
 * Gives the ids in each SVG under `root` names of this call's own, with everything in that SVG that
 * names them.
 */
export const renameSvgIds = (root: Element) => {
  const drawings = [root, ...root.querySelectorAll("svg")].filter(
    (element) => element.localName == "svg" && !element.parentElement?.closest("svg")
  );
  for (const svg of drawings) {
    const elements = [svg, ...svg.querySelectorAll("*")];
    const named = elements.filter((element) => element.id);
    if (!named.length) continue;
    const prefix = `wg-copy-${++copies}-`;
    // Before the id, not in its place: Mermaid also styles by how an id ends (`[id$="-arrowhead"]`).
    const names = new Map(named.map(({ id }) => [id, prefix + id]));
    const rename = (id: string) => names.get(id);
    for (const element of elements) {
      renameReferences(element, rename);
      if (element.localName == "style" && element.textContent)
        element.textContent = renameInSheet(element.textContent, prefix, names);
    }
    for (const element of named) element.id = names.get(element.id) ?? "";
  }
};
