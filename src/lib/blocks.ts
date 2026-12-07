import type { Item } from "./data";

/**
 * The text of a task is saved as Markdown, and shown as blocks that can be edited one by
 * one. Inside a block `text` may have **bold** words; a "\n" is a new line in it.
 */
export type Block =
  | { type: "text" | "quote"; text: string }
  | { type: "heading"; text: string; level: number }
  | { type: "todo"; text: string; indent: number; done: boolean }
  | { type: "bullet"; text: string; indent: number }
  | { type: "number"; text: string; indent: number; start: number }
  | { type: "line" };

/** What belongs together stands on lines right below each other. */
const listed = (b: Block) =>
  b.type === "todo" || b.type === "bullet" || b.type === "number";

function readLine(line: string): Block {
  const heading = /^(#{1,3}) (.*)$/.exec(line);
  if (heading)
    return { type: "heading", level: heading[1].length, text: heading[2] };
  if (/^ {0,3}-{3,}\s*$/.test(line)) return { type: "line" };
  const quote = /^> ?(.*)$/.exec(line);
  if (quote) return { type: "quote", text: quote[1] };
  const item = /^(\s*)(?:[-*+]|(\d{1,3})[.)]) (.*)$/.exec(line);
  if (!item) return { type: "text", text: line };
  const indent = Math.min(
      4,
      Math.floor(item[1].replaceAll("\t", "  ").length / 2),
    ),
    text = item[3];
  if (item[2]) return { type: "number", indent, start: +item[2], text };
  const box = /^\[([ xX])\](?: (.*))?$/.exec(text);
  return box
    ? { type: "todo", indent, done: box[1] !== " ", text: box[2] ?? "" }
    : { type: "bullet", indent, text };
}

export function readBlocks(body: string): Block[] {
  const blocks: Block[] = [];
  let empty = 0;
  const lines = body.replace(/\r\n?/g, "\n").split("\n");
  for (const line of lines) {
    if (!line.trim()) {
      empty++;
      continue;
    }
    const next = readLine(line),
      last = blocks.at(-1);
    // Blocks have an empty line between them. What goes beyond that was made on purpose.
    for (let n = Math.floor((last ? empty - 1 : empty) / 2); n > 0; n--)
      blocks.push({ type: "text", text: "" });
    if (
      !empty &&
      last &&
      (last.type === "text" || last.type === "quote") &&
      last.type === next.type
    )
      last.text += "\n" + (next as typeof last).text;
    else blocks.push(next);
    empty = 0;
  }
  for (
    let n = blocks.length
      ? Math.floor(empty / 2)
      : Math.floor((empty - 1) / 2) + 1;
    n > 0;
    n--
  )
    blocks.push({ type: "text", text: "" });
  return blocks;
}

/** The number in front of each block of a numbered list; 0 for all others. */
export function numbers(
  blocks: { type: string; indent?: number; start?: number }[],
): number[] {
  // The last number on every level, as long as its list goes on.
  let levels: number[] = [];
  return blocks.map((b) => {
    if (b.type !== "todo" && b.type !== "bullet" && b.type !== "number") {
      levels = [];
      return 0;
    }
    const at = b.indent ?? 0;
    levels.length = Math.min(levels.length, at + 1);
    if (b.type !== "number") {
      levels.length = Math.min(levels.length, at);
      return 0;
    }
    return (levels[at] = levels[at] ? levels[at] + 1 : (b.start ?? 1));
  });
}

export function writeBlocks(blocks: Block[]): string {
  const count = numbers(blocks);
  return blocks
    .map((b, n) => {
      const next = blocks[n + 1],
        pad = "indent" in b ? "  ".repeat(b.indent) : "";
      const text =
        b.type === "line"
          ? "---"
          : b.type === "heading"
            ? "#".repeat(b.level) + " " + b.text.replaceAll("\n", " ")
            : b.type === "quote"
              ? "> " + b.text.replaceAll("\n", "\n> ")
              : b.type === "text"
                ? b.text
                : pad +
                  (b.type === "todo"
                    ? `- [${b.done ? "x" : " "}] `
                    : b.type === "number"
                      ? count[n] + ". "
                      : "- ") +
                  b.text.replaceAll("\n", " ");
      return text + (!next ? "" : listed(b) && listed(next) ? "\n" : "\n\n");
    })
    .join("");
}

/** The boxes in a text: how many there are, and how many are ticked. */
export function boxes(body: string) {
  const all = readBlocks(body).filter((b) => b.type === "todo");
  return { all: all.length, done: all.filter((b) => b.done).length };
}
/** How much of a task is done, from 0 to 1, going by its boxes. */
export function progress(task: Pick<Item, "status" | "body">): number {
  const { all, done } = boxes(task.body);
  return task.status === "Done" ? 1 : done / (all || 1);
}
