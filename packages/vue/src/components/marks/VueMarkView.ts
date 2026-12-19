// Adapted from react-wordgard's ReactMarkView for Vue: draws a Vue mark's component, its content
// going to its NodeContent. No effects: VueDocTile builds the tiles over what it commits.
import { computed, defineComponent, getCurrentInstance, h, shallowRef } from "vue";
import type { Mark } from "wordgard/doc";

import {
  type ChildView,
  type DecoElt,
  attrsToRecord,
  checkPosRead,
  createDecorationHandlers,
  createShapeHandle,
  decorationRoot,
  shapeAttributes,
} from "@stesura/wordgard-view";
import { provideDecoration } from "../../contexts/provideDecoration.js";
import { markComponent } from "../../decorations/VueMarkType.js";
import { mergeRefs, rootRef } from "../../helpers/refs.js";

type Props = {
  elt: DecoElt;
  mark: Mark;
  views: readonly ChildView[];
};

export const VueMarkView = defineComponent(
  (props: Props) => {
    const instance = getCurrentInstance();
    if (!instance) throw new Error("No component instance");
    const { handle, ref, contentDOMRef } = createShapeHandle();
    const handlers = createDecorationHandlers(() => {
      checkPosRead(handle.root);
      const tile = handle.root?.isConnected ? handle.root.wgTile : undefined;
      if (!tile) throw new Error("This Vue mark isn't drawn");
      return tile.posBefore;
    });
    const views = shallowRef<readonly ChildView[] | null>(props.views);
    // A mark is no node: never selected.
    provideDecoration(
      { handlers, selected: computed(() => false) },
      { tagName: () => props.elt.tagName, attrs: () => attrsToRecord(shapeAttributes(props.elt)) },
      { content: { views, ref: contentDOMRef } }
    );
    const root = mergeRefs(ref, decorationRoot(handlers));
    const markProps = computed(() => ({ mark: props.mark, getPos: handlers.getPos }));
    const attach = rootRef(instance, root);
    return () => {
      const { elt } = props;
      views.value = props.views;
      const vnode = h(markComponent(elt), { markProps: markProps.value });
      return attach(vnode, elt.tagName);
    };
  },
  { props: ["elt", "mark", "views"] }
);
