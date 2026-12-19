// What react-wordgard and vue-wordgard take from the core. Not an API for apps: it changes with
// the views, released with them at the same version.
export { addEditorListener, type EditorEvent, listenersOf } from "./contexts/editorEvents.js";
export {
  createDecorationHandlers,
  type DecorationHandlers,
  decorationRoot,
} from "./decorations/decorationHandlers.js";
export { type ChildView, type NodeView, type WrapperView } from "./decorations/childViews.js";
export { shapeOf } from "./decorations/sameViews.js";
export { componentRegistry } from "./decorations/componentRegistry.js";
export { defineMarkShape, isComponentMark, type MarkShape } from "./decorations/markType.js";
export {
  createNodeWrappers,
  defineNodeWrappers,
  type NodeWrappers,
  type SelectTypes,
} from "./decorations/nodeWrapperType.js";
export {
  atomRef,
  type ComponentShape,
  createShapeHandle,
  createWrapperHandle,
  defineShape,
  nodePos,
  shapeAttributes,
} from "./decorations/shapeType.js";
export { rootReplaced } from "./decorations/replacedRoots.js";
export {
  type ShapePart,
  shapePart,
  shapeSelected,
  uneditable,
  VOID,
  wrappedPart,
} from "./decorations/shapeParts.js";
export { isComponentWidget, widgetRegistry, widgetRoot } from "./decorations/widgetType.js";
export { defineWrapper } from "./decorations/wrapperType.js";
export {
  addLayoutEffect,
  batch,
  type EditorLayoutEffect,
  type EditorValue,
  editorOf,
  findEditor,
  type StateField,
} from "./editorStore.js";
export { attrsToRecord, localTagName, namespaced } from "./helpers/elt.js";
export { checkPosRead } from "./helpers/posReads.js";
export { staticCopy } from "./helpers/staticCopy.js";
export { isTrailingBreak } from "./helpers/trailingBreak.js";
export { childViewKeys } from "./reactKeys.js";
export { type NodeCell, cellOf } from "./renderStore.js";
export { RenderedWordgard } from "./RenderedWordgard.js";
export {
  createDocTile,
  type HostedRenderer,
  hostDocTile,
  nodeViewOf,
  RefusedUpdate,
  RenderedDocTile,
  type Renderer,
  type RendererContext,
} from "./tile.js";
export { viewRoot, drawnRoot } from "./viewRoots.js";
export { type DecoElt, DocTile, type Tile, TileFlag } from "./wordgardInternals.js";
export type { Words } from "./words.js";
