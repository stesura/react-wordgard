import { describe, expect, it } from "vitest";

import { componentProps, eltProps } from "../helpers/props.js";

const html = (attrs: Record<string, string>) => eltProps("div", attrs);

describe("eltProps", () => {
  it("renames attributes React spells otherwise", () => {
    expect(
      html({
        class: "a",
        autocapitalize: "words",
        enterkeyhint: "go",
        for: "x",
        inputmode: "numeric",
        itemprop: "name",
        autocomplete: "off",
        formaction: "/a",
        formenctype: "text/plain",
        formmethod: "post",
        formnovalidate: "",
        formtarget: "_blank",
      })
    ).toEqual({
      className: "a",
      autoCapitalize: "words",
      enterKeyHint: "go",
      htmlFor: "x",
      inputMode: "numeric",
      itemProp: "name",
      autoComplete: "off",
      formAction: "/a",
      formEnctype: "text/plain",
      formMethod: "post",
      formNoValidate: "",
      formTarget: "_blank",
    });
  });

  it("matches names case-insensitively, and keeps others as they are", () => {
    expect(html({ CLASS: "a", "data-X": "1", title: "t" })).toEqual({
      className: "a",
      "data-X": "1",
      title: "t",
    });
  });

  it("turns boolean attributes on whatever their value", () => {
    expect(
      html({
        hidden: "",
        autofocus: "false",
        multiple: "",
        readonly: "",
        required: "",
        disabled: "",
      })
    ).toEqual({
      hidden: true,
      autoFocus: true,
      multiple: true,
      readOnly: true,
      required: true,
      disabled: true,
    });
  });

  it("reads contenteditable, spellcheck and draggable", () => {
    expect(html({ contenteditable: "" }).contentEditable).toBe(true);
    expect(html({ contenteditable: "true" }).contentEditable).toBe(true);
    expect(html({ contenteditable: "false" }).contentEditable).toBe(false);
    expect(html({ contenteditable: "plaintext-only" }).contentEditable).toBe("plaintext-only");
    expect(html({ contenteditable: "x" }).contentEditable).toBeNull();
    expect(html({ spellcheck: "" }).spellCheck).toBe(true);
    expect(html({ spellcheck: "false" }).spellCheck).toBe(false);
    expect(html({ spellcheck: "x" }).spellCheck).toBeNull();
    expect(html({ draggable: "false" }).draggable).toBe(false);
    expect(html({ draggable: "true" }).draggable).toBe(true);
  });

  it("parses numbers, dropping what isn't one", () => {
    expect(html({ colspan: "2", rowspan: "3", tabindex: "-1" })).toEqual({
      colSpan: 2,
      rowSpan: 3,
      tabIndex: -1,
    });
    expect(html({ colspan: "x", tabindex: "" })).toEqual({});
    expect(
      html({ maxlength: "5", minlength: "1", max: "9", min: "0", size: "4", rows: "2" })
    ).toEqual({ maxLength: "5", minLength: "1", max: "9", min: "0", size: "4", rows: "2" });
    expect(html({ maxlength: "x", rows: "" })).toEqual({});
    expect(html({ step: "any" }).step).toBe("any");
    expect(html({ step: "2" }).step).toBe("2");
    expect(html({ step: "0" })).toEqual({});
    expect(html({ step: "-1" })).toEqual({});
    expect(html({ step: "x" })).toEqual({});
  });

  it("passes style as STYLE on HTML, as an object on SVG", () => {
    expect(html({ style: "color: red" })).toEqual({ STYLE: "color: red" });
    expect(eltProps("svg:path", { style: "stroke-width: 2" })).toEqual({
      style: { strokeWidth: "2" },
    });
    expect(eltProps("svg:path", { STYLE: "fill: red" })).toEqual({ style: { fill: "red" } });
  });

  it("keeps SVG names, camelCasing those React expects", () => {
    expect(
      eltProps("svg:path", {
        "stroke-width": "2",
        "xlink:href": "#a",
        "xml:lang": "en",
        "xmlns:xlink": "http://www.w3.org/1999/xlink",
        viewBox: "0 0 1 1",
        tabindex: "0",
        class: "c",
        disabled: "",
      })
    ).toEqual({
      strokeWidth: "2",
      xlinkHref: "#a",
      xmlLang: "en",
      xmlnsXlink: "http://www.w3.org/1999/xlink",
      viewBox: "0 0 1 1",
      tabindex: "0",
      className: "c",
      disabled: true,
    });
  });
});

describe("componentProps", () => {
  it("gives the style as an object", () => {
    expect(componentProps({ class: "a", style: "background-color: red" })).toEqual({
      className: "a",
      style: { backgroundColor: "red" },
    });
  });
});
