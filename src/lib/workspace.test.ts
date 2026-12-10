import { beforeEach, describe, expect, it } from "vitest";
import { createLocalStorage, DATA_KEY } from "../storage/localStorage";
import { blank, type Item } from "./data";
import { createWorkspace, undoDelete } from "./workspace";

function memoryBackend() {
  const values = new Map<string, string>();
  return {
    full: false,
    getItem: (key: string) => values.get(key) ?? null,
    setItem(key: string, value: string) {
      if (this.full) throw new DOMException("full", "QuotaExceededError");
      values.set(key, value);
    },
  };
}

let backend: ReturnType<typeof memoryBackend>;
let workspace: ReturnType<typeof createWorkspace>;
let saves: number;

const open = () =>
  createWorkspace(createLocalStorage(backend), () => void saves++);
const save = (id: string, more: Partial<Item> = {}) =>
  workspace.commit({
    action: "save",
    item: { ...blank("task"), id, title: id, ...more },
  });
const find = (id: string) =>
  workspace.getState().items.find((i) => i.id === id)!;
const column = (status: string) =>
  workspace
    .getState()
    .items.filter((i) => i.kind === "task" && i.status === status)
    .map((i) => i.id)
    .join("");
const move = (id: string, status: string, before: string | null = null) =>
  workspace.commit({ action: "move", id, status, before });

beforeEach(() => {
  backend = memoryBackend();
  saves = 0;
  workspace = open();
  save("p", { kind: "project", status: "Active" });
});

describe("workspace", () => {
  it("keeps everything exactly as it was after a reload", () => {
    save("a", { project: "p", date: "", body: "**đậm**" });
    workspace.commit({
      action: "profile",
      profile: { name: "Phúc", light: true },
    });
    const reopened = open();
    reopened.load();
    expect(reopened.getState()).toEqual(workspace.getState());
    expect(find("a")).toEqual({
      ...blank("task"),
      id: "a",
      title: "a",
      project: "p",
      date: "",
      body: "**đậm**",
    });
  });

  it("counts every one of many quick changes", () => {
    const ids = [..."abcdefgh"];
    for (const id of ids) save(id);
    for (const id of ids)
      workspace.commit({
        action: "save",
        item: { ...find(id), status: "Done" },
      });
    expect(column("Done")).toBe("abcdefgh");
  });

  it("does not lose what another tab saved in the meantime", () => {
    const otherTab = open();
    otherTab.load();
    save("a");
    otherTab.commit({
      action: "save",
      item: { ...blank("note"), id: "n", title: "n" },
    });
    workspace.load();
    expect(workspace.getState().items.map((i) => i.id)).toEqual([
      "p",
      "a",
      "n",
    ]);
  });

  it("keeps the items of a deleted project", () => {
    save("a", { project: "p" });
    workspace.commit({ action: "delete", ids: ["p"] });
    expect(workspace.getState().items).toMatchObject([
      { id: "a", project: "" },
    ]);
  });

  it("takes a deletion back, to the place it had", () => {
    for (const id of "abc") save(id);
    const before = workspace.getState().items;
    workspace.commit({ action: "delete", ids: ["b"] });
    expect(find("b")).toBeUndefined();
    workspace.commit({ action: "restore", ids: ["b"], links: [] });
    expect(workspace.getState().items).toEqual(before);
    const counted = saves;
    workspace.commit({ action: "restore", ids: ["b"], links: [] });
    expect(saves).toBe(counted);
  });

  it("takes back the deletion of a project together with some of its tasks", () => {
    for (const id of "abc") save(id, { project: "p", group: "g" });
    save("q", { kind: "project", status: "Active" });
    const before = workspace.getState().items,
      ids = ["p", "a", "b"],
      undo = undoDelete(before, ids);
    workspace.commit({ action: "delete", ids });
    expect(workspace.getState().items.map((i) => i.id)).toEqual(["c", "q"]);
    expect(find("c").project).toBe("");
    workspace.commit(undo);
    expect(workspace.getState().items).toEqual(before);

    workspace.commit({ action: "delete", ids });
    save("c", { project: "q" });
    workspace.commit(undo);
    expect(find("c").project).toBe("q");
  });

  it("reports a failed save and does not show the unsaved change", () => {
    backend.full = true;
    expect(save("a")).toContain("Chưa lưu được");
    expect(find("a")).toBeUndefined();
  });

  it("reads tasks from before there were groups", () => {
    save("a", { project: "p", group: "Test ads" });
    save("b", { project: "p" });
    const data = JSON.parse(backend.getItem(DATA_KEY)!);
    for (const i of data.items) if (i.id !== "a") delete i.group;
    backend.setItem(DATA_KEY, JSON.stringify(data));
    workspace.load();
    expect([find("a").group, find("b").group]).toEqual(["Test ads", ""]);
    save("b", { ...find("b"), group: "Đơn hàng" });
    expect(find("b").group).toBe("Đơn hàng");
  });

  it("never overwrites data it cannot read", () => {
    backend.setItem(DATA_KEY, "{broken");
    workspace.load();
    expect(workspace.getState().failed).toContain("bị hỏng");
    expect(save("a")).toContain("Chưa lưu được");
    expect(backend.getItem(DATA_KEY)).toBe("{broken");
  });
});

describe("board", () => {
  beforeEach(() => {
    for (const id of "abcd") save(id, { project: "p" });
  });

  it("puts a task where it was dropped", () => {
    move("d", "Todo", "b");
    expect(column("Todo")).toBe("adbc");
    move("a", "Todo");
    expect(column("Todo")).toBe("dbca");
    move("c", "Todo", "d");
    expect(column("Todo")).toBe("cdba");
  });

  it("moves tasks without a project on their own board", () => {
    for (const id of "xy") save(id, { project: "" });
    move("y", "Done");
    move("x", "Done", "y");
    const loose = (status: string) =>
      [...column(status)].filter((id) => "xy".includes(id)).join("");
    expect([loose("Todo"), loose("Done")]).toEqual(["", "xy"]);
    expect(column("Todo")).toBe("abcd");
  });

  it("moves between columns, also into an empty one", () => {
    move("b", "Done");
    move("a", "Done", "b");
    move("d", "Done");
    expect([column("Todo"), column("Done")]).toEqual(["c", "abd"]);
  });

  it("stays right after hundreds of moves into the same gap", () => {
    move("c", "Todo", "b");
    for (let n = 0; n < 300; n++) {
      move(n % 2 ? "c" : "d", "Todo", "b");
      expect(column("Todo")).toBe(n % 2 ? "adcb" : "acdb");
    }
  });

  it("changes only the moved task, and nothing for a place that is gone", () => {
    const before = JSON.parse(backend.getItem(DATA_KEY)!).items;
    move("d", "Todo", "b");
    const after = JSON.parse(backend.getItem(DATA_KEY)!).items;
    expect(
      after.filter(
        (i: Item, n: number) =>
          i.id === "d" || JSON.stringify(i) === JSON.stringify(before[n]),
      ),
    ).toHaveLength(after.length);
    const counted = saves;
    move("a", "Todo", "gone");
    expect(column("Todo")).toBe("adbc");
    expect(saves).toBe(counted);
  });
});
