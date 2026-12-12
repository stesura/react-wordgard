// The public API of the Vue view (vue-wordgard), as packages/react/src/index.ts is
// react-wordgard's.
export { VueWordgard } from "./VueWordgard.js";
export { DecorationRoot } from "./components/DecorationRoot.js";
export { NodeContent } from "./components/NodeContent.js";
export { WordgardDoc } from "./components/WordgardDoc.js";
export { WordgardEditor } from "./components/WordgardEditor.js";
export { WordgardScope } from "./components/WordgardScope.js";
export { WrappedNode } from "./components/WrappedNode.js";
export {
  type MarkComponentProps,
  type MarkShapeOptions,
  createMarkShape,
} from "./decorations/VueMarkType.js";
export { type NodeWrapperComponentProps, nodeWrapper } from "./decorations/VueNodeWrapper.js";
export {
  type ShapeComponentProps,
  type VueShape,
  createShape,
} from "./decorations/VueShapeType.js";
export {
  type WidgetComponentProps,
  type WidgetTypeSpec,
  createWidgetType,
} from "./decorations/VueWidgetType.js";
export {
  type WrapperComponentProps,
  type WrapperOptions,
  createWrapper,
} from "./decorations/VueWrapperType.js";
export { useDecorationAttrs } from "./hooks/useDecorationAttrs.js";
export { useEditorEffect } from "./hooks/useEditorEffect.js";
export { useEditorEventListener } from "./hooks/useEditorEventListener.js";
export { useEditorField, useEditorFieldEntry } from "./hooks/useEditorField.js";
export { type EditorLayoutEffect, useEditorLayoutEffect } from "./hooks/useEditorLayoutEffect.js";
export { useEditorState } from "./hooks/useEditorState.js";
export { useMergedDOMRefs } from "./hooks/useMergedDOMRefs.js";
export { useIgnoreMutation } from "./hooks/useIgnoreMutation.js";
export { useIsNodeSelected } from "./hooks/useIsNodeSelected.js";
export { useNodePos } from "./hooks/useNodePos.js";
export { useSelectNode } from "./hooks/useSelectNode.js";
export { useStopEvent } from "./hooks/useStopEvent.js";
export { useWordgard, useWordgardRef } from "./hooks/useWordgard.js";
export { batch, isTrailingBreak, staticCopy } from "@stesura/wordgard-view";
