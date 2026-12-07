import { baseKeymap, chainCommands, toggleMark } from "prosemirror-commands";
import { closeHistory, history, redo, undo } from "prosemirror-history";
import { InputRule, inputRules, undoInputRule } from "prosemirror-inputrules";
import { keymap } from "prosemirror-keymap";
import { type Node, type NodeType, Slice } from "prosemirror-model";
import {
  type EditorState,
  Plugin,
  TextSelection,
  type Transaction,
} from "prosemirror-state";
import {
  Decoration,
  DecorationSet,
  type EditorView,
  type NodeViewConstructor,
} from "prosemirror-view";
import { numbers, readBlocks } from "../blocks";
import {
  backspace,
  convert,
  enter,
  indentBy,
  lineBreak,
  moveBy,
  tick,
  tickHere,
} from "./commands";
import {
  bullet,
  heading,
  line,
  listed,
  number,
  para,
  quote,
  schema,
  todo,
  toNodes,
  toText,
} from "./document";

export const bold = toggleMark(schema.marks.bold);

/** Typed at the start of a block, this turns it into another kind. */
const sign = (
  typed: RegExp,
  type: NodeType,
  attrs: (found: RegExpMatchArray) => Record<string, unknown> = () => ({}),
) =>
  new InputRule(typed, (state, found, start, end) => {
    const { $from } = state.selection,
      node = $from.parent;
    // A box can also be typed behind the sign of a list.
    if (node.type !== para && !(listed(node) && type === todo)) return null;
    const tr = state.tr.delete(start, end),
      pos = $from.before(1);
    return convert(
      tr,
      [{ node: tr.doc.nodeAt(pos)!, pos }],
      type,
      attrs(found),
    );
  });

const typing = inputRules({
  rules: [
    sign(/^(#{1,3}) $/, heading, (found) => ({ level: found[1].length })),
    sign(/^\[([ x]?)\] $/i, todo, (found) => ({
      done: found[1].toLowerCase() === "x",
    })),
    sign(/^[-*+] $/, bullet),
    sign(/^(\d{1,3})[.)] $/, number, (found) => ({ start: +found[1] })),
    sign(/^> $/, quote),
    new InputRule(/^---$/, (state) => {
      const { $from } = state.selection;
      if ($from.parent.type !== para || $from.parent.textContent !== "--")
        return null;
      const at = $from.before(1),
        tr = state.tr.replaceWith(at, $from.after(1), [
          line.create(),
          para.create(),
        ]);
      return tr.setSelection(TextSelection.create(tr.doc, at + 2));
    }),
    new InputRule(
      /(?:^|\s)\*\*([^*\s](?:[^*]*[^*\s])?)\*\*$/,
      (state, found, _start, end) => {
        const words = found[1],
          // The last sign is not in the text yet.
          from = end - words.length - 3;
        return state.tr
          .delete(end - 1, end)
          .delete(from, from + 2)
          .addMark(from, from + words.length, schema.mark("bold"))
          .removeStoredMark(schema.marks.bold);
      },
    ),
  ],
});

const keys = keymap({
  Enter: enter,
  "Shift-Enter": lineBreak,
  Backspace: chainCommands(undoInputRule, backspace, baseKeymap.Backspace),
  Tab: indentBy(1),
  "Shift-Tab": indentBy(-1),
  "Mod-b": bold,
  "Mod-z": undo,
  "Shift-Mod-z": redo,
  "Mod-y": redo,
  "Mod-Enter": tickHere,
  "Alt-Shift-ArrowUp": moveBy(-1),
  "Alt-Shift-ArrowDown": moveBy(1),
});

const ADDRESS = /https?:\/\/[^\s<>"“”]*[^\s<>"“”.,;:!?)\]'’*]/g;

/** What is only drawn: the numbers of lists, links, and a hint where nothing is written. */
function drawn({ doc, selection }: EditorState): DecorationSet {
  const all: Decoration[] = [],
    count = numbers(
      doc.content.content.map((n) => ({ type: n.type.name, ...n.attrs })),
    );
  doc.forEach((node, pos, n) => {
    const attrs: Record<string, string> = {};
    if (count[n]) attrs["data-number"] = count[n] + ".";
    if (!node.content.size && node.isTextblock) {
      attrs.class = "empty";
      const here = selection.empty && selection.$from.parent === node;
      if (node.type === para && (here || doc.childCount === 1))
        attrs["data-hint"] =
          doc.childCount === 1
            ? "Viết các bước, link, điều cần nhớ… hoặc gõ “/” để chèn"
            : "Gõ “/” để chèn";
    }
    if (Object.keys(attrs).length)
      all.push(Decoration.node(pos, pos + node.nodeSize, attrs));
    node.forEach((text, offset) => {
      for (const found of text.text?.matchAll(ADDRESS) ?? []) {
        const from = pos + 1 + offset + found.index;
        all.push(
          Decoration.inline(from, from + found[0].length, {
            nodeName: "a",
            href: found[0],
          }),
        );
      }
    });
  });
  return DecorationSet.create(doc, all);
}

/** Text goes in and out as Markdown, so that nothing strange comes along from web pages. */
const clipboard = new Plugin({
  props: {
    clipboardTextSerializer(slice) {
      const only = slice.content.childCount === 1 && slice.content.firstChild!;
      return only && only.isTextblock && slice.openStart
        ? only.textBetween(0, only.content.size)
        : toText(slice.content);
    },
    handlePaste(view, e) {
      const text = e.clipboardData?.getData("text/plain").replace(/\s+$/, "");
      if (!text) return false;
      const nodes = toNodes(readBlocks(text)),
        { $from } = view.state.selection,
        fresh = !$from.parent.content.size && $from.parent.isTextblock,
        tr = view.state.tr;
      if (nodes.length === 1 && nodes[0].type === para)
        tr.replaceSelection(new Slice(nodes[0].content, 0, 0));
      else if (fresh) {
        const at = $from.before(1);
        tr.replaceWith(at, $from.after(1), nodes);
        const end = nodes.reduce((sum, n) => sum + n.nodeSize, at);
        tr.setSelection(TextSelection.near(tr.doc.resolve(end - 1), -1));
      } else
        tr.replaceSelection(
          new Slice(
            schema.node("doc", null, nodes).content,
            nodes[0].type === para ? 1 : 0,
            nodes.at(-1)!.type === para ? 1 : 0,
          ),
        );
      view.dispatch(tr.scrollIntoView().setMeta("paste", true));
      return true;
    },
  },
});

/** An entry with a box. Ticking it does not call for the keyboard of a phone. */
export const todoView: NodeViewConstructor = (first, view, getPos) => {
  const dom = document.createElement("div"),
    box = document.createElement("button"),
    contentDOM = document.createElement("div");
  box.type = "button";
  box.tabIndex = -1;
  box.contentEditable = "false";
  box.setAttribute("role", "checkbox");
  box.setAttribute("aria-label", "Đã xong");
  box.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
  box.onmousedown = (e) => e.preventDefault();
  box.onclick = () => tick(getPos()!)(view.state, view.dispatch);
  dom.append(box, contentDOM);
  dom.className = "todo";
  const draw = (n: Node) => {
    dom.classList.toggle("done", n.attrs.done);
    dom.style.setProperty("--indent", n.attrs.indent);
    box.setAttribute("aria-checked", String(n.attrs.done));
  };
  draw(first);
  return {
    dom,
    contentDOM,
    update(n) {
      if (n.type !== todo) return false;
      draw(n);
      return true;
    },
    stopEvent: (e) => box.contains(e.target as HTMLElement),
    ignoreMutation: (m) =>
      m.type !== "selection" && !contentDOM.contains(m.target),
  };
};

export const plugins = () => [
  typing,
  keys,
  keymap(baseKeymap),
  history(),
  clipboard,
  new Plugin({
    props: {
      decorations: drawn,
      handleClick(_view, _pos, e) {
        const link = (e.target as HTMLElement).closest("a");
        if (!link || e.button) return false;
        window.open(link.href, "_blank", "noopener");
        return true;
      },
    },
  }),
];

const shape = (doc: Node) =>
  doc.content.content.map((n) => n.type.name + JSON.stringify(n.attrs)).join();
/** Undo goes back line by line and choice by choice, however fast someone types. */
export const inSteps = (tr: Transaction): Transaction =>
  tr.docChanged && shape(tr.before) !== shape(tr.doc) ? closeHistory(tr) : tr;

/** The place of a "/" that asks for the menu, and what is written behind it. */
export function slashAt({ selection }: EditorState) {
  const { $from, empty } = selection;
  if (!empty || !$from.parent.isTextblock) return null;
  const found = /(?:^|\s)\/([\p{L}\p{M}\d ]{0,20})$/u.exec(
    $from.parent.textBetween(0, $from.parentOffset, undefined, "\n"),
  );
  return (
    found && {
      from: $from.pos - found[1].length - 1,
      to: $from.pos,
      query: found[1],
    }
  );
}

/** Which block lies at this height, as its number and its place in the document. */
export function blockAt(view: EditorView, y: number) {
  const { doc } = view.state;
  let pos = 0;
  for (let n = 0; n < doc.childCount; n++) {
    const dom = view.nodeDOM(pos) as HTMLElement | null,
      box = dom?.getBoundingClientRect();
    if (dom && box && (y < box.bottom + 2 || n === doc.childCount - 1))
      return { index: n, pos, box, dom };
    pos += doc.child(n).nodeSize;
  }
  return null;
}
