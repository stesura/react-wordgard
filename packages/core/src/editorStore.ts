// Split from EditorContext.ts (named after react-prosemirror's EditorContext, rewritten for
// Wordgard), without React: the editor's store, effects and measures. One value per editor, which
// never changes, so memoised components aren't scanned for it.
import type { Wordgard } from "wordgard/editor";
import type { GardState } from "wordgard/state";

export type StateField<T> = GardState.Field<T> | GardState.Field.Derived<T>;

export type EditorStore = {
  // The state the DOM shows: published inside the flush, in the same React
  // commit as the document.
  readonly getState: () => GardState;
  readonly subscribe: (listener: () => void) => () => void;
  // Called when the published value of `field` changes or, given `key`, that entry of its map.
  readonly subscribeField: (
    field: StateField<unknown>,
    listener: () => void,
    key?: unknown
  ) => () => void;
};

const NONE = Symbol("none");

// A field the state lacks (a reconfiguration added or removed it) reads as
// NONE: its subscribers are told, and the hook reading it throws.
const read = (state: GardState, field: StateField<unknown>): unknown => {
  try {
    return state.field(field);
  } catch {
    return NONE;
  }
};

// A value that isn't a Map compares whole: its entries' subscribers are told of any change.
const entryOf = (value: unknown, key: unknown): unknown =>
  value instanceof Map ? value.get(key) : value;

type FieldListeners = {
  readonly all: Set<() => void>;
  readonly keys: Map<unknown, Set<() => void>>;
};

// One comparison per subscribed field per publish; entries only when the map changed.
const notifyFields = (
  fields: Map<StateField<unknown>, FieldListeners>,
  before: GardState,
  after: GardState
) => {
  const pending: (() => void)[] = [];
  for (const [field, { all, keys }] of fields) {
    const a = read(before, field);
    const b = read(after, field);
    if (a === b) continue;
    pending.push(...all);
    for (const [key, listeners] of keys) {
      if (entryOf(a, key) !== entryOf(b, key)) pending.push(...listeners);
    }
  }
  for (const listener of pending) listener();
};

// Reads in the flush's read phase, returning the write for its write phase, or
// null for none.
export type Measure = () => (() => void) | null;

export type EditorValue = {
  readonly wg: Wordgard;
  readonly store: EditorStore;
  // Runs `effect` once the editor's DOM is up to date: after the flush under
  // way or pending, or, when there's none, in a microtask, out of React's
  // commit (a flush from inside it couldn't render), before the paint.
  readonly afterFlush: (effect: () => void) => void;
  readonly cancel: (effect: () => void) => void;
  // Runs an effect's cleanup now, or, met inside a flush (a commit the flush's
  // publish runs), after it, where it may dispatch: queued with the effects,
  // before the effect's re-run.
  readonly cleanUp: (cleanup: () => void) => void;
  readonly measures: Set<Measure>;
  // Schedules the measures in the editor's next read phase.
  readonly requestMeasure: () => void;
};

/** The `read` and `write` pair `useEditorLayoutEffect` takes. */
export type EditorLayoutEffect<T> = {
  read: (wg: Wordgard) => T | undefined;
  write: (value: T, wg: Wordgard) => void;
};

// Registers useEditorLayoutEffect's pair, read anew each time it runs (React
// passes its latest), and asks for a measure. Returns its remover.
export const addLayoutEffect = <T>(
  { wg, measures, requestMeasure }: EditorValue,
  effect: () => EditorLayoutEffect<T>
) => {
  const measure: Measure = () => {
    const { read, write } = effect();
    const value = read(wg);
    return value === undefined ? null : () => write(value, wg);
  };
  measures.add(measure);
  requestMeasure();
  return () => {
    measures.delete(measure);
  };
};

// What the bridge drives: the doc tile publishes and schedules the measures,
// ReactWordgard marks its flush and runs the effects after it, WordgardDoc
// asks for them once the editor is in the page. `batch`, its renderer's (set
// with the doc tile), runs a change and commits what components draw from it.
type Editor = EditorValue & {
  readonly publish: (state: GardState) => void;
  readonly readMeasures: (wg: Wordgard) => void;
  readonly runEffects: () => void;
  readonly requestEffects: () => void;
  flushing: boolean;
  batch: (change: () => void) => void;
};

const editors = new WeakMap<Wordgard, Editor>();

/**
 * Runs `change` and commits what the editor's components draw from it before
 * returning, through its renderer (React's `flushSync`, Vue's pending
 * updates): a store set in a bare `wg.scheduleDOMWrite` is in the DOM for the
 * read phase after it. Only the components the editor draws (its document's
 * app context, in Vue) commit. Throws where the renderer can't commit: inside
 * a component's render.
 */
export const batch = (wg: Wordgard, change: () => void): void => editorOf(wg).batch(change);

export const editorOf = (wg: Wordgard): Editor => {
  const found = editors.get(wg);
  if (found) return found;
  let state = wg.state;
  const listeners = new Set<() => void>();
  const fields = new Map<StateField<unknown>, FieldListeners>();
  const effects = new Set<() => void>();
  // The effects runs of runEffects have taken and not run yet, one per run:
  // an effect cancelled meanwhile (a scope switched by a flush an earlier
  // effect forced) is skipped.
  const taken: Set<() => void>[] = [];
  const measures = new Set<Measure>();
  let requested = false;
  // After a flush the DOM shows `state`, even when a dispatch since then
  // (an update listener's) has put `wg.state` ahead.
  const cleanups = new WeakSet<() => void>();
  const runEffects = () => {
    if (!wg.connected) {
      // An effect never runs off the page; a cleanup still does.
      for (const effect of effects) {
        if (!cleanups.has(effect)) continue;
        effects.delete(effect);
        effect();
      }
      return;
    }
    const pending = new Set(effects);
    effects.clear();
    taken.push(pending);
    try {
      // Iterating the set skips what `cancel` deletes from it.
      for (const effect of pending) {
        pending.delete(effect);
        effect();
      }
    } finally {
      taken.splice(taken.indexOf(pending), 1);
    }
  };
  // Without a flush under way or pending, the DOM is up to date.
  const requestEffects = () => {
    if (requested) return;
    requested = true;
    // eslint-disable-next-line no-restricted-syntax -- effects of a change without a flush wait for any flush it starts
    queueMicrotask(() => {
      requested = false;
      if (!editor.flushing && wg.state == state) runEffects();
    });
  };
  const readMeasures = (wg: Wordgard) => {
    const writes = [...measures].flatMap((measure) => measure() ?? []);
    // A scheduled write makes Wordgard measure again.
    if (!writes.length) return;
    // Component state set by a write commits now, on the same paint.
    wg.scheduleDOMWrite(() =>
      editor.batch(() => {
        for (const write of writes) write();
      })
    );
  };
  const editor: Editor = {
    wg,
    store: {
      getState: () => state,
      subscribe: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      subscribeField: (field, listener, key) => {
        let found = fields.get(field);
        if (!found) fields.set(field, (found = { all: new Set(), keys: new Map() }));
        const { all, keys } = found;
        const set = key === undefined ? all : (keys.get(key) ?? new Set<() => void>());
        if (key !== undefined) keys.set(key, set);
        set.add(listener);
        return () => {
          set.delete(listener);
          if (key !== undefined && !set.size) keys.delete(key);
          if (!all.size && !keys.size) fields.delete(field);
        };
      },
    },
    afterFlush: (effect) => {
      effects.add(effect);
      if (!editor.flushing) requestEffects();
    },
    cancel: (effect) => {
      effects.delete(effect);
      for (const pending of taken) pending.delete(effect);
    },
    cleanUp: (cleanup) => {
      if (!editor.flushing) return cleanup();
      cleanups.add(cleanup);
      effects.add(cleanup);
    },
    measures,
    requestMeasure: () => wg.scheduleDOMRead(readMeasures),
    publish: (next) => {
      if (next == state) return;
      const before = state;
      state = next;
      for (const listener of listeners) listener();
      if (fields.size) notifyFields(fields, before, next);
    },
    readMeasures,
    runEffects,
    requestEffects,
    flushing: false,
    batch: (change) => change(),
  };
  editors.set(wg, editor);
  return editor;
};

// The editor's value when react-wordgard drives it (WordgardEditor made it).
export const findEditor = (wg: Wordgard): EditorValue | undefined => editors.get(wg);
