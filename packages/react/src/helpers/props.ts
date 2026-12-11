// Adapted from react-prosemirror, for Wordgard: `draggable`, `hidden`,
// `colspan` and `rowspan` render as Wordgard's own setAttribute does (shape
// attributes, such as an image's `draggable="false"`, go through here), and
// SVG and MathML elements, which Wordgard draws, keep their attribute names.
// mergeReactProps is left out: nothing uses it.

import type { CSSProperties, HTMLProps } from "react";

import { localTagName, namespaced } from "@stesura/wordgard-view";

let patched = false;

// The attribute names passed as they are on SVG or MathML elements, `tabindex`
// in place of React's `tabIndex`.
const foreignNames = new Set<string>();

// React's warnings about the props this file chooses: `STYLE`, and the
// attribute names on SVG and MathML.
export const isSilencedWarning = (data: unknown[]) => {
  const [message, prop, correction] = data;
  return (
    typeof message === "string" &&
    message.includes("Invalid DOM property `%s`. Did you mean `%s`?") &&
    ((prop === "STYLE" && correction === "style") ||
      (typeof prop === "string" && foreignNames.has(prop)))
  );
};

const patchConsoleError = () => {
  if (patched) return;

  const consoleError = console.error;
  console.error = (...data: unknown[]) => {
    if (!isSilencedWarning(data)) consoleError(...data);
  };
  patched = true;
};

// SVG attributes React takes camelCased, `stroke-width` as `strokeWidth`. Other
// hyphenated names, which React passes through, keep theirs.
const svgHyphenated = new Set(
  (
    "accent-height alignment-baseline arabic-form baseline-shift cap-height clip-path clip-rule " +
    "color-interpolation color-interpolation-filters color-profile color-rendering dominant-baseline " +
    "enable-background fill-opacity fill-rule flood-color flood-opacity font-family font-size " +
    "font-size-adjust font-stretch font-style font-variant font-weight glyph-name " +
    "glyph-orientation-horizontal glyph-orientation-vertical horiz-adv-x horiz-origin-x " +
    "image-rendering letter-spacing lighting-color marker-end marker-mid marker-start " +
    "overline-position overline-thickness paint-order pointer-events rendering-intent " +
    "shape-rendering stop-color stop-opacity strikethrough-position strikethrough-thickness " +
    "stroke-dasharray stroke-dashoffset stroke-linecap stroke-linejoin stroke-miterlimit " +
    "stroke-opacity stroke-width text-anchor text-decoration text-rendering transform-origin " +
    "underline-position underline-thickness unicode-bidi unicode-range units-per-em v-alphabetic " +
    "v-hanging v-ideographic v-mathematical vector-effect vert-adv-y vert-origin-x vert-origin-y " +
    "word-spacing writing-mode x-height"
  ).split(" ")
);

const foreignMapped = new Set(["class", "style", "hidden", "disabled", "multiple", "required"]);

// HTML attribute names React spells otherwise, by their lower case.
const renamed = new Map([
  ["class", "className"],
  ["autocapitalize", "autoCapitalize"],
  ["autocomplete", "autoComplete"],
  ["enterkeyhint", "enterKeyHint"],
  ["for", "htmlFor"],
  ["formaction", "formAction"],
  ["formenctype", "formEnctype"],
  ["formmethod", "formMethod"],
  ["formnovalidate", "formNoValidate"],
  ["formtarget", "formTarget"],
  ["inputmode", "inputMode"],
  ["itemprop", "itemProp"],
]);

// Boolean attributes: present means on, whatever the value.
const booleans = new Map([
  ["autofocus", "autoFocus"],
  ["disabled", "disabled"],
  ["hidden", "hidden"],
  ["multiple", "multiple"],
  ["readonly", "readOnly"],
  ["required", "required"],
]);

// Numbers React takes as numbers, and those it takes as strings: dropped when
// they aren't numbers.
const numbers = new Map([
  ["colspan", "colSpan"],
  ["rowspan", "rowSpan"],
  ["tabindex", "tabIndex"],
]);
const numericStrings = new Map([
  ["max", "max"],
  ["maxlength", "maxLength"],
  ["min", "min"],
  ["minlength", "minLength"],
  ["rows", "rows"],
  ["size", "size"],
]);

// `""` and `"true"` are on, `"false"` off, anything else unset.
const enumerated = (value: string) =>
  value === "" || value === "true" ? true : value === "false" ? false : null;

type Prop = readonly [name: string, value: unknown];

// An SVG or MathML attribute: as it is, unless React expects it camelCased.
const foreignProp = (name: string, value: string): Prop => {
  if (svgHyphenated.has(name) || /^(xlink|xml|xmlns):/.test(name))
    return [name.replaceAll(/[-:]([a-z])/g, (_, char: string) => char.toUpperCase()), value];
  foreignNames.add(name);
  return [name, value];
};

// An HTML attribute as a React prop, or null to drop it.
const htmlProp = (name: string, value: string, foreign: boolean): Prop | null => {
  const lower = name.toLowerCase();
  const prop = renamed.get(lower);
  if (prop) return [prop, value];
  const flag = booleans.get(lower);
  if (flag) return [flag, true];
  const number = numbers.get(lower);
  const parsed = parseInt(value, 10);
  if (number) return Number.isNaN(parsed) ? null : [number, parsed];
  const numeric = numericStrings.get(lower);
  if (numeric) return Number.isNaN(parsed) ? null : [numeric, value];
  switch (lower) {
    // HACK: React expects the `style` prop to be an object mapping from CSS
    // property name to value. However, it will pass un-recognized props through
    // to the underlying DOM element, and HTML attributes are case insensitive.
    // So we use `STYLE` instead, which React doesn't intercept, but the DOM
    // treats as `style`. Not on SVG or MathML, whose attribute names keep their
    // case: those get the object.
    case "style":
      return foreign ? ["style", cssToStyle(value)] : ["STYLE", value];
    case "contenteditable":
      return ["contentEditable", value === "plaintext-only" ? value : enumerated(value)];
    case "spellcheck":
      return ["spellCheck", enumerated(value)];
    case "draggable":
      return ["draggable", value !== "false"];
    case "step":
      return value === "any" || parsed > 0 ? ["step", value] : null;
    default:
      return [name, value];
  }
};

/**
 * Given a record of HTML attributes, returns the equivalent React props.
 * `foreign`: an SVG or MathML element's, whose `stroke-width` and
 * `xlink:href` React takes as `strokeWidth` and `xlinkHref`.
 */
const htmlAttrsToReactProps = (
  attrs: Record<string, string>,
  foreign = false
): HTMLProps<HTMLElement> => {
  patchConsoleError();
  const props: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(attrs)) {
    // React 19 sets a camelCased prop, `contentEditable` or `tabIndex`, under
    // that name, whose case SVG and MathML keep: there, attributes go as they
    // are. React maps `class` and `style` itself, and would drop the booleans
    // given "".
    const prop =
      foreign && !foreignMapped.has(name.toLowerCase())
        ? foreignProp(name, value)
        : htmlProp(name, value, foreign);
    if (prop) props[prop[0]] = prop[1];
  }
  return props;
};

// An Elt's tag as React takes it: Wordgard's `svg:path` is React's `path`. React
// gives <svg> and <math> their namespace, and what's inside them inherits it.
export const reactTagName = localTagName;

// An Elt's attributes as React props.
export const eltProps = (tagName: string, attrs: Record<string, string>) =>
  htmlAttrsToReactProps(attrs, namespaced.test(tagName));

// A style attribute as React's style object, for merging with a component's:
// `background-color` as `backgroundColor`, custom properties as they are.
export const cssToStyle = (css: string | undefined): CSSProperties => {
  const style: Record<string, string> = {};
  for (const declaration of css?.split(";") ?? []) {
    const colon = declaration.indexOf(":");
    if (colon < 0) continue;
    const name = declaration.slice(0, colon).trim();
    const value = declaration.slice(colon + 1).trim();
    if (!name || !value) continue;
    const key = name.startsWith("--")
      ? name
      : name
          .replace(/^-ms-/, "ms-")
          .replaceAll(/-([a-z])/g, (_, char: string) => char.toUpperCase());
    style[key] = value;
  }
  return style;
};

// Not in react-prosemirror: the props a React decoration's component gets for
// a root it draws by hand, Wordgard's style as an object it can merge with its
// own (`STYLE`, a string, would overwrite its `style` when Wordgard's changes).
export const componentProps = (attrs: Record<string, string>): HTMLProps<HTMLElement> => {
  const { style, ...rest } = attrs;
  const props = htmlAttrsToReactProps(rest);
  return style ? { ...props, style: cssToStyle(style) } : props;
};
