// staticCopy on an SVG that names its own parts, as Mermaid's: each copy draws with its own.
import { staticCopy } from "../helpers/staticCopy.js";

const DIAGRAM = `<p id="block"><svg id="chart" aria-labelledby="title other" viewBox="0 0 100 20" width="100" height="20">
  <title id="title">A flow</title>
  <style>#chart .node { fill: rgb(1, 2, 3); } #chart .edge { marker-end: url(#chart_arrow); stroke: #fff; } #box\\.1 rect { fill: rgb(4, 5, 6); } [id$="_arrow"] path { fill: rgb(7, 8, 9); }</style>
  <defs><marker id="chart_arrow"><path d="M0 0L4 2L0 4z"></path></marker><symbol id="box.1"><rect width="9" height="9"></rect></symbol></defs>
  <rect class="node" width="20" height="20"></rect>
  <path class="edge" d="M20 10H80"></path>
  <path class="line" d="M20 15H80" marker-end="url(#chart_arrow)" style="marker-start: url(&quot;#chart_arrow&quot;)"></path>
  <use href="#box.1"></use><a href="#elsewhere"></a>
</svg></p>`;

const hosts: Element[] = [];
afterEach(() => {
  for (const host of hosts.splice(0)) host.remove();
});

const mount = (...children: Element[]) => {
  const host = document.createElement("div");
  host.append(...children);
  document.body.append(host);
  hosts.push(host);
  return host;
};

const diagram = () => {
  const host = mount();
  host.innerHTML = DIAGRAM;
  const block = host.querySelector("p");
  if (!block) throw new Error("No block");
  return { host, block };
};

const part = (copy: Element, selector: string) => {
  const found = copy.querySelector(selector);
  if (!found) throw new Error(`No ${selector}`);
  return found;
};

/** The ids `copy`'s attributes and computed styles name. */
const namedBy = (copy: Element) => {
  const markers = [
    getComputedStyle(part(copy, ".edge")).markerEnd,
    getComputedStyle(part(copy, ".line")).markerStart,
    part(copy, ".line").getAttribute("marker-end") ?? "",
  ].map((value) => /#([^"')]+)/.exec(value)?.[1] ?? "");
  const used = part(copy, "use").getAttribute("href")?.slice(1) ?? "";
  const label = part(copy, "svg").getAttribute("aria-labelledby")?.split(" ")[0] ?? "";
  return [...markers, used, label];
};

describe("staticCopy of an SVG with ids", () => {
  it("draws each copy with its own parts, the original hidden", () => {
    const { host, block } = diagram();
    const copies = [staticCopy(block), staticCopy(block)];
    host.hidden = true;
    mount(...copies);
    for (const copy of copies) {
      expect(getComputedStyle(part(copy, ".node")).fill).toBe("rgb(1, 2, 3)");
      expect(getComputedStyle(part(copy, ".edge")).stroke).toBe("rgb(255, 255, 255)");
      // An id escaped in the sheet, and one styled by how it ends.
      expect(getComputedStyle(part(copy, "symbol rect")).fill).toBe("rgb(4, 5, 6)");
      expect(getComputedStyle(part(copy, "marker path")).fill).toBe("rgb(7, 8, 9)");
      for (const id of namedBy(copy)) {
        const target = document.getElementById(id);
        expect(target && copy.contains(target)).toBe(true);
      }
      expect(copy.hasAttribute("id")).toBe(false);
      expect(part(copy, "a").getAttribute("href")).toBe("#elsewhere");
      expect(part(copy, "svg").getAttribute("aria-labelledby")).toMatch(/ other$/);
    }
    const ids = [...document.querySelectorAll("[id]")].map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(part(block, "svg").id).toBe("chart");
  });

  it("copies a copy with ids of its own again", () => {
    const { block } = diagram();
    const copy = staticCopy(block);
    const again = staticCopy(copy);
    mount(copy, again);
    expect(part(again, "svg").id).not.toBe(part(copy, "svg").id);
    expect(getComputedStyle(part(again, ".node")).fill).toBe("rgb(1, 2, 3)");
    for (const id of namedBy(again)) expect(again.contains(document.getElementById(id))).toBe(true);
  });
});
