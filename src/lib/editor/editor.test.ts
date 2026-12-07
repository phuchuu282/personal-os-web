import { undo } from "prosemirror-history";
import { type Command, EditorState, TextSelection } from "prosemirror-state";
import { describe, expect, it } from "vitest";
import {
  backspace,
  enter,
  indentBy,
  lineBreak,
  moveBlock,
  moveBy,
  removeBlock,
  tickHere,
  turnInto,
  writeBelow,
} from "./commands";
import { bullet, heading, para, quote, toBody, toDoc, todo } from "./document";
import { inSteps, plugins, slashAt } from "./plugins";

/** The cursor stands at "|"; a second one ends the selection. */
function open(text: string) {
  const places: number[] = [];
  let state = EditorState.create({ doc: toDoc(text), plugins: plugins() });
  for (let found = true; found;) {
    found = false;
    state.doc.descendants((node, pos) => {
      const at = node.text?.indexOf("|") ?? -1;
      if (found || at < 0) return;
      found = true;
      places.push(pos + at);
      state = state.apply(
        state.tr.delete(pos + at, pos + at + 1).setMeta("addToHistory", false),
      );
    });
  }
  const [from, to = from] = places;
  if (places.length)
    state = state.apply(
      state.tr.setSelection(TextSelection.create(state.doc, from, to)),
    );
  return {
    run(...commands: Command[]) {
      for (const command of commands)
        command(state, (tr) => (state = state.apply(inSteps(tr))));
      return this;
    },
    type(text: string) {
      state = state.apply(inSteps(state.tr.insertText(text)));
      return this;
    },
    apply(make: (s: EditorState) => ReturnType<typeof moveBlock>) {
      const tr = make(state);
      if (tr) state = state.apply(inSteps(tr));
      return this;
    },
    get body() {
      return toBody(state.doc);
    },
    get state() {
      return state;
    },
  };
}
/** Where the block with this number begins. */
const start = (state: EditorState, n: number) =>
  state.doc.resolve(0).posAtIndex(n);

describe("writing", () => {
  it("changes nothing in a note that is only opened", () => {
    for (const body of [
      "",
      "Một dòng",
      "Một\nhai\n\nba",
      "# Đầu mục\n\n- [x] xong\n- [ ] chưa\n  - con\n\n> **Xong khi:** có số\n\n---\n\n3. ba\n4. bốn",
      "2 * 3 * 4 và a_b_c, <b>không phải thẻ</b>, https://a.vn/?q=1*2",
    ])
      expect(open(body).body).toBe(body);
  });
  it("goes on with a list, and ends it at an empty entry", () => {
    expect(open("- [x] một|").run(enter).type("hai").body).toBe(
      "- [x] một\n- [ ] hai",
    );
    expect(open("- một|").run(enter, enter).type("hết").body).toBe(
      "- một\n\nhết",
    );
    expect(open("- một\n  - con|").run(enter, enter).type("hai").body).toBe(
      "- một\n  - con\n- hai",
    );
  });
  it("writes ordinary text after a heading, and parts a line in two", () => {
    expect(open("# Đầu|").run(enter).type("chữ").body).toBe("# Đầu\n\nchữ");
    expect(open("một|hai").run(enter).body).toBe("một\n\nhai");
    expect(open("một|hai").run(lineBreak).body).toBe("một\nhai");
    expect(open("- [x] |việc").run(enter).body).toBe("- [ ] \n- [x] việc");
  });
  it("takes back the kind of a line before joining it with the one above", () => {
    expect(open("trên\n\n# |dưới").run(backspace).body).toBe("trên\n\ndưới");
    expect(open("- một\n  - |hai").run(backspace).body).toBe("- một\n- hai");
    expect(open("trên\n\n---\n\n|dưới").run(backspace).body).toBe(
      "trên\n\ndưới",
    );
  });
  it("goes at most one step further in than the entry above", () => {
    const list = open("- một\n- hai|");
    expect(list.run(indentBy(1), indentBy(1)).body).toBe("- một\n  - hai");
    expect(list.run(indentBy(-1), indentBy(-1)).body).toBe("- một\n- hai");
    expect(open("- một|").run(indentBy(1)).body).toBe("- một");
  });
  it("ticks and unticks the entry with the cursor", () => {
    const list = open("- [ ] một\n- [ ] hai|");
    expect(list.run(tickHere).body).toBe("- [ ] một\n- [x] hai");
    expect(list.run(tickHere).body).toBe("- [ ] một\n- [ ] hai");
    expect(open("chữ|").run(tickHere).body).toBe("chữ");
  });
});

describe("kinds of lines", () => {
  it("turns every chosen line into entries, and back into text", () => {
    const text = open("m|ột\nhai\n\nba|");
    expect(text.run(turnInto(todo)).body).toBe(
      "- [ ] một\n- [ ] hai\n- [ ] ba",
    );
    expect(text.run(turnInto(para)).body).toBe("một\n\nhai\n\nba");
  });
  it("keeps bold words, and lines within a quote", () => {
    expect(open("**đậm** và\nthường|").run(turnInto(quote)).body).toBe(
      "> **đậm** và\n> thường",
    );
    expect(open("**đậm** thôi|").run(turnInto(heading)).body).toBe(
      "# **đậm** thôi",
    );
  });
  it("keeps the cursor at the same letter", () => {
    const text = open("một\nhai|\nba").run(turnInto(bullet)).type("!");
    expect(text.body).toBe("- một\n- hai!\n- ba");
  });
});

describe("moving lines", () => {
  it("puts a line anywhere, and nothing is lost", () => {
    const at = (from: number, to: number) =>
      open("a\n\n- b\n- c\n\n# d").apply((s) =>
        moveBlock(s, start(s, from), to),
      ).body;
    expect(at(0, 4)).toBe("- b\n- c\n\n# d\n\na");
    expect(at(3, 0)).toBe("# d\n\na\n\n- b\n- c");
    expect(at(2, 1)).toBe("a\n\n- c\n- b\n\n# d");
    expect(at(1, 1)).toBe("a\n\n- b\n- c\n\n# d");
    expect(at(1, 2)).toBe("a\n\n- b\n- c\n\n# d");
  });
  it("moves with the cursor, and stops at the ends", () => {
    const list = open("- a\n- b\n- c|");
    expect(list.run(moveBy(-1), moveBy(-1), moveBy(-1)).type("!").body).toBe(
      "- c!\n- a\n- b",
    );
  });
  it("removes a line, also the only one", () => {
    expect(open("a\n\nb").apply((s) => removeBlock(s, 0)).body).toBe("b");
    expect(open("a").apply((s) => removeBlock(s, 0)).body).toBe("");
  });
  it("writes below a line, and uses an empty one", () => {
    expect(open("a\n\nb").apply((s) => writeBelow(s, 0, "/")).body).toBe(
      "a\n\n/\n\nb",
    );
    expect(open("").apply((s) => writeBelow(s, 0, "x")).body).toBe("x");
  });
});

it("undoes line by line, however fast it was written", () => {
  const text = open("|").type("một").run(enter).type("hai").run(turnInto(todo));
  expect(text.body).toBe("một\n\n- [ ] hai");
  expect(text.run(undo).body).toBe("một\n\nhai");
  expect(text.run(undo).body).toBe("một");
  expect(text.run(undo).body).toBe("");
});

it("opens the menu for a slash at the start of a word only", () => {
  const query = (text: string) => slashAt(open(text).state)?.query;
  expect(query("/|")).toBe("");
  expect(query("chữ /đầu m|")).toBe("đầu m");
  expect(query("1/2|")).toBeUndefined();
  expect(query("https://a.vn/b|")).toBeUndefined();
});
