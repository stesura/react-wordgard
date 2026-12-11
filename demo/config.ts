// The demo's editor configuration, shared by its React, Vue and Svelte demos, each giving the
// decorations its own components draw. Tables come without their extension's cell selection.
import { Command, Menu, toggleBlock } from "wordgard/command";
import { Wordgard, dropCursor, menuBar } from "wordgard/editor";
import { history } from "wordgard/history";
import {
  alignment,
  backgroundColor,
  blockDoc,
  blockquote,
  bulletList,
  code,
  codeBlock,
  color,
  emphasis,
  heading,
  horizontalRule,
  lineBreak,
  link,
  orderedList,
  paragraph,
  strikethrough,
  strong,
  subscript,
  superscript,
  underline,
} from "wordgard/schema";
import { GardState } from "wordgard/state";
import {
  CaptionedFigure,
  Cell,
  Figure,
  HeaderCell,
  Image,
  ImageAlt,
  ImageSize,
  Link,
  Table,
  TableRow,
} from "wordgard/types";

import { imageForm } from "./imageForm.js";
import { Callout, CalloutKind, CalloutTitle, Mention } from "./schema.js";

const calloutButton = Menu.Button.define({
  run: Command.bind(toggleBlock, Callout),
  label: "Callout",
  description: "Toggle a callout",
  enable: (state) => !state.readOnly,
  parent: Menu.Group.insert,
});

export const demoConfig = (decorations: GardState.Extension[]) => [
  blockDoc(),
  paragraph(),
  heading(),
  blockquote(),
  bulletList(),
  orderedList(),
  codeBlock(),
  // inlineMarks() without link.tooltip: the demo's link shape draws the link's card.
  strong(),
  emphasis(),
  GardState.schemaElement.of(Link),
  link.button,
  link.keyBinding,
  link.pasteOver,
  code(),
  underline(),
  strikethrough(),
  superscript(),
  subscript(),
  color(),
  backgroundColor(),
  alignment(),
  lineBreak(),
  horizontalRule(),
  GardState.schemaElement.of([
    Callout,
    CalloutKind,
    CalloutTitle,
    Mention,
    Image,
    Figure,
    ImageAlt,
    ImageSize,
    CaptionedFigure,
    Table,
    TableRow,
    Cell,
    HeaderCell,
  ]),
  history(),
  menuBar(),
  dropCursor(),
  calloutButton,
  imageForm,
  Wordgard.label("Demo document"),
  ...decorations,
];
