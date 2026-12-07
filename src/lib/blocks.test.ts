import { expect, test } from "vitest";
import { progress, readBlocks, writeBlocks } from "./blocks";

const again = (body: string) => writeBlocks(readBlocks(body));

test("reads every kind of block", () => {
  expect(
    readBlocks(
      "Mở đầu\n\n# Cần hỏi\n\n- [x] Một\n- [ ] Hai\n  - con\n1. a\n2. b\n\n> Xong khi\n> đủ\n\n---",
    ),
  ).toEqual([
    { type: "text", text: "Mở đầu" },
    { type: "heading", level: 1, text: "Cần hỏi" },
    { type: "todo", indent: 0, done: true, text: "Một" },
    { type: "todo", indent: 0, done: false, text: "Hai" },
    { type: "bullet", indent: 1, text: "con" },
    { type: "number", indent: 0, start: 1, text: "a" },
    { type: "number", indent: 0, start: 2, text: "b" },
    { type: "quote", text: "Xong khi\nđủ" },
    { type: "line" },
  ]);
});

test.each([
  "",
  "Một dòng",
  "Dòng một\nDòng hai",
  "Đoạn một\n\nĐoạn hai",
  "Đoạn một\n\n\n\nĐoạn hai",
  "\n\nĐoạn",
  "Đoạn\n\n",
  "\n\n",
  "- [ ] a\n- [x] b\n\n- c".replace("\n\n", "\n"),
  "1. a\n  1. con\n  2. con\n2. b\n\nGiữa\n\n3. c",
  "# A\n\n## B\n\n### C",
  "> a\n> b\n\nc\n\n---\n\nd",
  "Có **chữ đậm** và https://a.vn/b?c=1#d",
  "- [ ] \n- \n1. ",
])("writes what it read: %j", (body) => {
  expect(again(body)).toBe(body);
});

test("leaves ordinary text alone", () => {
  for (const text of [
    "#nhãn",
    "-5 độ",
    "*quan trọng*",
    "2026 là năm nay",
    "1.500.000 đ",
    "[ ] chưa",
    "-",
    "2026.",
  ])
    expect(readBlocks(text)).toEqual([{ type: "text", text }]);
});

test("settles on one form after the first edit", () => {
  for (const body of [
    "a\n",
    "a\n\n\nb",
    "a\n- b\nc",
    "* a\n+ b",
    "1) a\n1) b",
    "\r\na\r\nb",
    "- [X] a\n\n\n\n- b",
  ])
    expect(again(again(body))).toBe(again(body));
});

test("counts the ticked boxes", () => {
  const todo = { status: "Todo", body: "- [x] a\n- [ ] b\n- [ ] c\n- [x] d" };
  expect(progress(todo)).toBe(0.5);
  expect(progress({ ...todo, status: "Done" })).toBe(1);
  expect(progress({ status: "In Progress", body: "Không có ô nào" })).toBe(0);
});
