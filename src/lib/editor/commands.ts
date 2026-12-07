import type { Node, NodeType } from "prosemirror-model";
import {
  type Command,
  type EditorState,
  NodeSelection,
  Selection,
  TextSelection,
  type Transaction,
} from "prosemirror-state";
import { br, line, listed, para, quote, schema, todo } from "./document";

const DEEPEST = 4;

/** The blocks the selection touches, with their positions. */
function chosen({ doc, selection }: Pick<EditorState, "doc" | "selection">) {
  const found: { node: Node; pos: number }[] = [];
  doc.nodesBetween(selection.from, selection.to, (node, pos) => {
    found.push({ node, pos });
    return false;
  });
  return found;
}

/** Makes the blocks another kind. Where that kind has only one line, each line gets its own. */
export const turnInto =
  (type: NodeType, attrs: Record<string, unknown> = {}): Command =>
  (state, dispatch) => {
    const blocks = chosen(state).filter((b) => b.node.isTextblock);
    if (!blocks.length) return false;
    if (dispatch) dispatch(convert(state.tr, blocks, type, attrs));
    return true;
  };
export function convert(
  tr: Transaction,
  blocks: { node: Node; pos: number }[],
  type: NodeType,
  attrs: Record<string, unknown>,
): Transaction {
  let { anchor, head } = tr.selection;
  const whole = type === para || type === quote;
  for (const { node, pos } of [...blocks].reverse()) {
    const parts: Node[][] = [[]],
      breaks: number[] = [];
    node.forEach((child, offset) => {
      if (child.type === br && !whole) {
        parts.push([]);
        breaks.push(pos + 1 + offset);
      } else parts.at(-1)!.push(child);
    });
    const own = {
      ...("indent" in node.attrs && { indent: node.attrs.indent }),
      ...attrs,
    };
    tr.replaceWith(
      pos,
      pos + node.nodeSize,
      parts.map((p) => type.create(own, p)),
    );
    // A line break takes one place, the border between two blocks takes two.
    const before = (at: number) => breaks.filter((b) => b < at).length;
    [anchor, head] = [anchor + before(anchor), head + before(head)];
  }
  return tr.setSelection(
    TextSelection.between(tr.doc.resolve(anchor), tr.doc.resolve(head)),
  );
}

/** Entries go at most one step further in than the one above them. */
export const indentBy =
  (step: 1 | -1): Command =>
  (state, dispatch) => {
    const blocks = chosen(state).filter((b) => listed(b.node));
    if (!blocks.length) return false;
    const tr = state.tr;
    for (const { node, pos } of blocks) {
      const above = tr.doc.resolve(pos).nodeBefore,
        most = above && listed(above) ? above.attrs.indent + 1 : 0,
        indent = Math.max(
          0,
          Math.min(
            node.attrs.indent + step,
            step > 0 ? most : DEEPEST,
            DEEPEST,
          ),
        );
      if (indent !== node.attrs.indent)
        tr.setNodeMarkup(pos, null, { ...node.attrs, indent });
    }
    if (dispatch && tr.docChanged) dispatch(tr);
    return true;
  };

export const enter: Command = (state, dispatch) => {
  const { selection } = state;
  if (selection instanceof NodeSelection) {
    if (!selection.node.isBlock) return false;
    const tr = state.tr.insert(selection.to, para.create());
    dispatch?.(
      tr
        .setSelection(TextSelection.create(tr.doc, selection.to + 1))
        .scrollIntoView(),
    );
    return true;
  }
  const tr = state.tr.deleteSelection(),
    { $from } = tr.selection,
    node = $from.parent;
  if (!node.isTextblock) return false;
  if (!dispatch) return true;
  const list = listed(node),
    start = $from.before();
  if (!node.content.size && node.type !== para) {
    // An empty entry ends the list.
    if (list && node.attrs.indent)
      tr.setNodeMarkup(start, null, {
        ...node.attrs,
        indent: node.attrs.indent - 1,
      });
    else tr.setNodeMarkup(start, para, {});
  } else {
    const type = list ? node.type : para,
      attrs = list ? { indent: node.attrs.indent } : {};
    if ($from.parentOffset || node.type === para)
      tr.split($from.pos, 1, [{ type, attrs }]);
    else tr.insert(start, type.create(attrs));
  }
  dispatch(tr.scrollIntoView());
  return true;
};

export const lineBreak: Command = (state, dispatch, view) => {
  const { $from } = state.selection;
  if ($from.parent.type !== para && $from.parent.type !== quote)
    return enter(state, dispatch, view);
  dispatch?.(state.tr.replaceSelectionWith(br.create()).scrollIntoView());
  return true;
};

/** At the start of a block: first it becomes ordinary text, only then it joins the one above. */
export const backspace: Command = (state, dispatch) => {
  const { $from, empty } = state.selection;
  if (!empty || $from.parentOffset || !$from.parent.isTextblock) return false;
  const node = $from.parent,
    pos = $from.before();
  if (listed(node) && node.attrs.indent) return indentBy(-1)(state, dispatch);
  if (node.type !== para) {
    dispatch?.(state.tr.setNodeMarkup(pos, para, {}));
    return true;
  }
  const above = state.doc.resolve(pos).nodeBefore;
  if (above?.type !== line) return false;
  dispatch?.(state.tr.delete(pos - above.nodeSize, pos));
  return true;
};

export const tick =
  (pos: number): Command =>
  (state, dispatch) => {
    const node = state.doc.nodeAt(pos);
    if (node?.type !== todo) return false;
    dispatch?.(
      state.tr.setNodeMarkup(pos, null, {
        ...node.attrs,
        done: !node.attrs.done,
      }),
    );
    return true;
  };
export const tickHere: Command = (state, dispatch) => {
  const { $from } = state.selection;
  return $from.depth > 0 && tick($from.before(1))(state, dispatch);
};

/** Puts the block at `pos` in front of the one that is number `to` now. */
export function moveBlock(
  state: EditorState,
  pos: number,
  to: number,
): Transaction | null {
  const { doc, selection } = state,
    from = doc.resolve(pos).index(0),
    node = doc.child(from);
  if (to === from || to === from + 1) return null;
  let target = 0;
  for (let n = 0; n < to; n++) target += doc.child(n).nodeSize;
  if (target > pos) target -= node.nodeSize;
  const tr = state.tr.delete(pos, pos + node.nodeSize).insert(target, node),
    inside = selection.from - pos;
  return tr.setSelection(
    node.isTextblock && inside > 0 && inside < node.nodeSize
      ? TextSelection.create(tr.doc, target + inside)
      : Selection.near(tr.doc.resolve(target + 1)),
  );
}
export const moveBy =
  (step: 1 | -1): Command =>
  (state, dispatch) => {
    const { $from } = state.selection,
      index = $from.index(0),
      to = step < 0 ? index - 1 : index + 2;
    if (to < 0 || to > state.doc.childCount) return false;
    const tr = moveBlock(state, $from.posAtIndex(index, 0), to);
    if (tr) dispatch?.(tr.scrollIntoView());
    return !!tr;
  };

export function removeBlock(state: EditorState, pos: number): Transaction {
  const node = state.doc.nodeAt(pos)!,
    tr = state.tr;
  return state.doc.childCount > 1
    ? tr.delete(pos, pos + node.nodeSize)
    : tr.replaceWith(pos, pos + node.nodeSize, para.create());
}

/** An empty line below the block at `pos`, with the cursor in it and the given text. */
export function writeBelow(
  state: EditorState,
  pos: number,
  text = "",
): Transaction {
  const node = state.doc.nodeAt(pos)!,
    reuse = node.type === para && !node.content.size,
    at = reuse ? pos : pos + node.nodeSize,
    tr = reuse ? state.tr : state.tr.insert(at, para.create());
  if (text) tr.insert(at + 1, schema.text(text));
  return tr
    .setSelection(TextSelection.create(tr.doc, at + 1 + text.length))
    .scrollIntoView();
}
