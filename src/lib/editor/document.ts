import { Fragment, type Node, Schema } from "prosemirror-model";
import { type Block, readBlocks, writeBlocks } from "../blocks";

const indent = { default: 0 };

/**
 * A flat row of blocks, also for lists: an entry knows how far it is indented. That makes
 * every block something that can be moved or turned into another kind on its own.
 */
export const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    para: {
      group: "block",
      content: "inline*",
      parseDOM: [{ tag: "p" }],
      toDOM: () => ["p", 0],
    },
    heading: {
      group: "block",
      content: "inline*",
      attrs: { level: { default: 1 } },
      defining: true,
      toDOM: (n) => ["h" + (n.attrs.level + 2), 0],
    },
    // The box to tick is drawn by the view.
    todo: {
      group: "block",
      content: "inline*",
      attrs: { indent, done: { default: false } },
      defining: true,
      toDOM: (n) => ["div", { class: "todo", ...shift(n) }, 0],
    },
    bullet: {
      group: "block",
      content: "inline*",
      attrs: { indent },
      defining: true,
      toDOM: (n) => ["div", { class: "bullet", ...shift(n) }, 0],
    },
    number: {
      group: "block",
      content: "inline*",
      attrs: { indent, start: { default: 1 } },
      defining: true,
      toDOM: (n) => ["div", { class: "number", ...shift(n) }, 0],
    },
    quote: {
      group: "block",
      content: "inline*",
      defining: true,
      toDOM: () => ["blockquote", 0],
    },
    line: { group: "block", toDOM: () => ["div", { class: "rule" }, ["hr"]] },
    br: {
      group: "inline",
      inline: true,
      selectable: false,
      parseDOM: [{ tag: "br" }],
      toDOM: () => ["br"],
      leafText: () => "\n",
    },
    text: { group: "inline" },
  },
  marks: {
    bold: { parseDOM: [{ tag: "b, strong" }], toDOM: () => ["b", 0] },
  },
});
function shift(n: Node) {
  return { style: "--indent:" + n.attrs.indent };
}
export const { para, heading, todo, bullet, number, quote, line, br } =
  schema.nodes;

/** The entries of lists. */
export const listed = (n: Node) => "indent" in n.attrs;

const BOLD = /\*\*(\S(?:.*?\S)?)\*\*/g;

function inline(text: string): Fragment {
  const nodes: Node[] = [];
  text.split("\n").forEach((part, n) => {
    if (n) nodes.push(br.create());
    let from = 0;
    for (const found of part.matchAll(BOLD)) {
      if (found.index > from)
        nodes.push(schema.text(part.slice(from, found.index)));
      nodes.push(schema.text(found[1], [schema.mark("bold")]));
      from = found.index + found[0].length;
    }
    if (from < part.length) nodes.push(schema.text(part.slice(from)));
  });
  return Fragment.from(nodes);
}

export function inlineText(content: Fragment): string {
  let all = "";
  content.forEach((n) => {
    const text = n.isText ? n.text! : "\n";
    // Spaces at the ends of bold words stay outside, or it would not be read as bold.
    const [, before, words, after] = /^(\s*)(.*?)(\s*)$/s.exec(text)!;
    all += n.marks.length && words ? `${before}**${words}**${after}` : text;
  });
  return all;
}

export function toNodes(blocks: Block[]): Node[] {
  return blocks.map((b) => {
    if (b.type === "line") return line.create();
    const { type, text, ...attrs } = b;
    return schema.nodes[type === "text" ? "para" : type].create(
      attrs,
      inline(text),
    );
  });
}
export const toDoc = (body: string) =>
  schema.node("doc", null, toNodes(readBlocks(body)));

function toBlock(n: Node): Block {
  return (
    n.type === line
      ? { type: "line" }
      : {
          ...n.attrs,
          type: n.type === para ? "text" : n.type.name,
          text: inlineText(n.content),
        }
  ) as Block;
}
export function toText(nodes: Fragment): string {
  return writeBlocks(nodes.content.map(toBlock));
}
/** What is saved. Empty lines at the end are only there to write on. */
export function toBody(doc: Node): string {
  const blocks = doc.content.content.map(toBlock);
  for (
    let last = blocks.at(-1);
    last?.type === "text" && !last.text.trim();
    last = blocks.at(-1)
  )
    blocks.pop();
  return writeBlocks(blocks);
}
