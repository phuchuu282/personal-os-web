import { describe, expect, it } from "vitest";
import { createLocalStorage } from "../storage/localStorage";
import { blank, type Item } from "./data";
import { createBackup, readMoney, readTransfer } from "./transfer";
import { createWorkspace } from "./workspace";

const uuid = (n: number) =>
  `0b0e7c1a-1111-4111-8111-${String(n).padStart(12, "0")}`;
const hex = (n: number) => String(n).padStart(24, "a");
const item = (n: number, more: Partial<Item> = {}): Item => ({
  ...blank("task"),
  id: uuid(n),
  title: "Mục " + n,
  ...more,
});

function createDevice() {
  const values = new Map<string, string>();
  const local = createLocalStorage({
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
  });
  return { local, ...createWorkspace(local) };
}

describe("Việc của tôi", () => {
  const record = (n: number) => ({
    id: hex(n),
    order: n,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    deletedAt: null as string | null,
  });
  const project = {
    ...record(2),
    areaId: hex(1),
    name: "Web mới",
    description: "Mô tả",
    status: "paused",
    dueDate: null,
  };
  const task = {
    ...record(5),
    projectId: hex(2),
    title: "Gọi thợ",
    description: "Hỏi giá",
    status: "waiting",
    priority: "high",
    dueDate: "2026-12-20",
    labels: ["Gấp", "Nhà"],
    checklist: [
      { id: "c", text: "Đo", done: true },
      { id: "d", text: "Chụp ảnh", done: false },
    ],
    completedAt: null,
  };
  const file = (changes: object = {}) =>
    JSON.stringify({
      version: 1,
      areas: [
        { ...record(1), name: "Kinh doanh", color: "blue", icon: "shop" },
      ],
      projects: [project],
      tasks: [
        task,
        {
          ...task,
          ...record(4),
          title: "Mua sơn",
          projectId: null,
          dueDate: null,
          status: "done",
          labels: [],
          checklist: [],
          description: "",
        },
        { ...task, ...record(6), deletedAt: "2026-12-02T00:00:00.000Z" },
      ],
      ...changes,
    });

  it("brings everything over, in the same order and without deleted tasks", () => {
    const [p, first, second, ...more] = readTransfer(file());
    expect(more).toEqual([]);
    expect(p).toMatchObject({
      kind: "project",
      title: "Web mới",
      status: "Paused",
      date: "",
      body: "Mô tả\n\nLĩnh vực: Kinh doanh",
    });
    expect(first).toMatchObject({
      kind: "task",
      title: "Mua sơn",
      status: "Done",
      date: "",
      project: "",
      body: "",
    });
    expect(second).toMatchObject({
      title: "Gọi thợ",
      status: "In Progress",
      priority: "High",
      date: "2026-12-20",
      project: p.id,
      focus: false,
      body: "Hỏi giá\n\n- [x] Đo\n- [ ] Chụp ảnh\n\nNhãn: Gấp, Nhà\n\nTrạng thái cũ: Chờ",
    });
  });

  it("adds nothing the second time, and its own backup accepts the new ids", () => {
    const device = createDevice();
    device.commit({ action: "import", items: readTransfer(file()) });
    device.commit({ action: "import", items: readTransfer(file()) });
    expect(device.getState().items).toHaveLength(3);
    expect(readTransfer(createBackup(device.local.read()))).toEqual(
      device.getState().items,
    );
  });

  it("refuses broken entries", () => {
    expect(() =>
      readTransfer(file({ tasks: [{ ...task, priority: "?" }] })),
    ).toThrow("định dạng");
  });
});

describe("Personal OS", () => {
  it("reads what the local server shows", () => {
    const items = [
      item(1, { kind: "project", status: "Archived" }),
      item(2, { project: uuid(1), focus: true }),
      item(3, { kind: "note", body: "# A" }),
    ];
    const raw = JSON.stringify({
      mode: "local",
      items,
      name: "Phúc",
      light: false,
      owner: uuid(9),
      email: "toi@example.com",
      revision: 7,
      signedIn: true,
    });
    expect(readTransfer(raw)).toEqual(items);
  });

  it("reads backups from before there were groups", () => {
    const { group: _, ...old } = item(1),
      items = [old, item(2, { group: "Test ads" })];
    expect(readTransfer(JSON.stringify({ items })).map((i) => i.group)).toEqual(
      ["", "Test ads"],
    );
  });

  it("adds what is missing, keeps the rest, and can be undone", () => {
    const device = createDevice();
    device.commit({ action: "save", item: item(1, { title: "Đã sửa" }) });
    const items = [item(1), item(2)];
    device.commit({ action: "import", items });
    expect(device.getState().items.map((i) => i.title)).toEqual([
      "Đã sửa",
      "Mục 2",
    ]);
    device.commit({ action: "undo-import", ids: [uuid(2)] });
    expect(device.getState().items.map((i) => i.title)).toEqual(["Đã sửa"]);
    device.commit({ action: "import", items });
    expect(device.getState().items).toHaveLength(2);
  });

  it("restores money from a backup, and can undo that", () => {
    const device = createDevice(),
      other = createDevice(),
      settings = {
        id: "settings" as const,
        kind: "settings" as const,
        payday: 10,
        statement: 22,
        due: 6,
      },
      cycle = {
        id: "cycle:2026-12",
        kind: "cycle" as const,
        salary: 20_000_000,
        allowance: 8_000_000,
        debt: 0,
        statement: null,
        paid: null,
      },
      // from the first version of the page
      old = { id: uuid(1), kind: "card" as const, name: "Thẻ A", day: 15 };
    for (const record of [settings, cycle, old])
      device.commit({ action: "save-money", record });
    const money = readMoney(createBackup(device.local.read()));
    expect(money).toEqual([settings, cycle, old]);
    const own = { ...settings, payday: 11 };
    other.commit({ action: "save-money", record: own });
    other.commit({ action: "import", items: [], money });
    expect(other.getState().money).toEqual([own, cycle, old]);
    other.commit({ action: "undo-import", ids: [cycle.id, old.id] });
    expect(other.getState().money).toEqual([own]);
    expect(readMoney(JSON.stringify({ items: [] }))).toEqual([]);
  });

  it("removes links to projects that are not in the file", () => {
    expect(
      readTransfer(
        JSON.stringify({ items: [item(1, { project: uuid(5) })] }),
      )[0].project,
    ).toBe("");
  });

  it.each([
    ["no JSON", "xin chào", "không phải file dữ liệu"],
    ["null", "null", "không phải dữ liệu"],
    ["something else", '{"name":"khác"}', "không phải dữ liệu"],
    [
      "a page opened without signing in",
      '{"mode":"local","signedIn":false}',
      "chưa đăng nhập",
    ],
    [
      "a newer backup",
      '{"app":"personal-os","version":99,"items":[]}',
      "mới hơn",
    ],
    [
      "an event that ends before it starts",
      JSON.stringify({
        items: [item(1, { kind: "event", time: "10:00", end: "09:00" })],
      }),
      "định dạng",
    ],
    [
      "an unknown status",
      JSON.stringify({ items: [item(1, { status: "Active" })] }),
      "định dạng",
    ],
  ])("refuses %s", (_name, raw, message) => {
    expect(() => readTransfer(raw)).toThrow(message);
  });
});
