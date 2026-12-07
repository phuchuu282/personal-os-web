import { describe, expect, it } from "vitest";
import {
  blank,
  daysUntil,
  groupsOf,
  type Item,
  lookUp,
  LOOSE,
  type Place,
} from "./data";

const make = (kind: Item["kind"], id: string, more: Partial<Item> = {}) => ({
  ...blank(kind),
  id,
  title: id,
  ...more,
});
const items = [
  make("project", "old", { status: "Archived" }),
  make("project", "shop"),
  make("task", "a", { project: "shop", group: "Ads" }),
  make("task", "b", { project: "shop", group: "Đơn" }),
  make("task", "c", { project: "old" }),
  make("task", "d"),
  make("note", "n", { project: "shop" }),
];
const look = (some: Item[], more: Partial<Place> = {}) => {
  const { project, own } = lookUp(some, {
    project: "",
    group: "",
    done: false,
    ...more,
  });
  return [project?.id, own.map((i) => i.id).join("")];
};

describe("the page of a project", () => {
  it("shows the chosen one, or else the first that is not archived", () => {
    expect(look(items)).toEqual(["shop", "ab"]);
    expect(look(items, { project: "old" })).toEqual(["old", "c"]);
    expect(look(items, { project: "gone" })).toEqual(["shop", "ab"]);
  });
  it("shows tasks without a project when asked to, or when there is no project", () => {
    expect(look(items, { project: LOOSE })).toEqual([undefined, "d"]);
    expect(look([make("task", "d")])).toEqual([undefined, "d"]);
    expect(look([])).toEqual([undefined, ""]);
  });
});

it("gives each group its own shade, whatever the order of the tasks", () => {
  const groups = groupsOf(items);
  expect([...groups.keys()]).toEqual(["Ads", "Đơn"]);
  expect(new Set(groups.values()).size).toBe(2);
  expect(groupsOf([...items].reverse()).get("Ads")).toBe(groups.get("Ads"));
});

it("counts days across the end of a month and a year", () => {
  expect(daysUntil("2027-01-17", "2026-12-08")).toBe(40);
  expect(daysUntil("2026-12-07", "2026-12-08")).toBe(-1);
});
