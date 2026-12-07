import { beforeEach, describe, expect, it } from "vitest";
import { blank, type Item } from "../lib/data";
import { createWorkspace } from "../lib/workspace";
import { createFakeGitHub } from "./fakeGitHub";
import { openGitHub, parseRepo } from "./github";
import { createLocalStorage, DATA_KEY } from "./localStorage";
import { createSync } from "./sync";

const connection = { repo: "toi/du-lieu", token: "good-token" };
let github: ReturnType<typeof createFakeGitHub>;

function createDevice() {
  const values = new Map<string, string>();
  const backend = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
  const local = createLocalStorage(backend);
  const sync = createSync({
    local,
    settings: backend,
    open: (target) => openGitHub(target, github.fetch),
  });
  const workspace = createWorkspace(local);
  sync.onRemoteChange(workspace.load);
  return {
    backend,
    local,
    sync,
    save(changes: Partial<Item> & { id: string }) {
      const own = workspace.getState().items.find((i) => i.id === changes.id);
      const item = { ...(own ?? blank("task")), ...changes };
      expect(workspace.commit({ action: "save", item })).toBeNull();
    },
    commit: workspace.commit,
    state: workspace.getState,
    titles: () =>
      workspace
        .getState()
        .items.map((i) => i.title)
        .sort(),
  };
}

async function connectedDevice() {
  const device = createDevice();
  await device.sync.connect(connection);
  return device;
}

beforeEach(() => {
  github = createFakeGitHub();
});

const card = (id: string, name = id) => ({
  action: "save-money" as const,
  record: { id, kind: "card" as const, name, day: 15, from: "2026-12" },
});

describe("money", () => {
  it("reaches the other device, with edits and deletions", async () => {
    const pc = await connectedDevice();
    const phone = await connectedDevice();
    pc.commit(card("a"));
    phone.commit(card("b"));
    for (const device of [pc, phone, pc]) await device.sync.syncNow();
    expect(phone.state().money.map((m) => m.id)).toEqual(
      expect.arrayContaining(["a", "b"]),
    );
    expect(pc.state().money).toHaveLength(2);

    pc.commit({
      action: "save-money",
      record: {
        id: "bill:a:2026-12",
        kind: "bill",
        card: "a",
        month: "2026-12",
        amount: 5,
        paid: false,
      },
    });
    pc.commit({ action: "delete-card", id: "a" });
    phone.commit(card("b", "Thẻ B"));
    for (const device of [pc, phone, pc]) await device.sync.syncNow();
    for (const device of [pc, phone])
      expect(device.state().money).toEqual([card("b", "Thẻ B").record]);
  });

  it("joins data from before there was any", async () => {
    const pc = await connectedDevice();
    pc.save({ id: "x", title: "Cũ" });
    const { money: _m, ...old } = JSON.parse(pc.backend.getItem(DATA_KEY)!);
    const raw = JSON.stringify({ ...old, version: 1 });
    pc.backend.setItem(DATA_KEY, raw);
    github.versions.push(raw);
    pc.commit(card("a"));
    await pc.sync.syncNow();
    const phone = await connectedDevice();
    expect(phone.titles()).toEqual(["Cũ"]);
    expect(phone.state().money).toEqual([card("a").record]);
    // An older app must refuse this file instead of dropping the money.
    expect(JSON.parse(github.versions.at(-1)!).version).toBe(2);
  });
});

describe("sync between two devices", () => {
  it("brings edits from one device to the other, both ways", async () => {
    const pc = await connectedDevice();
    const phone = await connectedDevice();
    pc.save({ id: "a", title: "Gọi thợ" });
    await pc.sync.syncNow();
    await phone.sync.syncNow();
    expect(phone.titles()).toEqual(["Gọi thợ"]);

    phone.save({ id: "a", title: "Gọi thợ điện ở Đà Nẵng" });
    await phone.sync.syncNow();
    await pc.sync.syncNow();
    expect(pc.titles()).toEqual(["Gọi thợ điện ở Đà Nẵng"]);
  });

  it("keeps edits that both devices made to different items without a network", async () => {
    const pc = await connectedDevice();
    pc.save({ id: "a", title: "A" });
    pc.save({ id: "b", title: "B" });
    await pc.sync.syncNow();
    const phone = await connectedDevice();
    pc.save({ id: "a", title: "A2" });
    phone.save({ id: "b", status: "Done" });
    phone.save({ id: "c", title: "C" });
    await pc.sync.syncNow();
    await phone.sync.syncNow();
    await pc.sync.syncNow();
    for (const device of [pc, phone]) {
      expect(device.titles()).toEqual(["A2", "B", "C"]);
      expect(device.state().items[1].status).toBe("Done");
    }
  });

  it("combines what both had before they were connected", async () => {
    const [pc, phone] = [createDevice(), createDevice()];
    pc.save({ id: "a", title: "A" });
    phone.save({ id: "b", title: "B" });
    await pc.sync.connect(connection);
    await phone.sync.connect(connection);
    await pc.sync.syncNow();
    expect(pc.titles()).toEqual(["A", "B"]);
    expect(phone.titles()).toEqual(["A", "B"]);
  });

  it("takes over the name and theme, also from a device that was set up earlier", async () => {
    const pc = await connectedDevice();
    pc.commit({ action: "profile", profile: { name: "Phúc", light: true } });
    await pc.sync.syncNow();
    const phone = await connectedDevice();
    expect(phone.state()).toMatchObject({ name: "Phúc", light: true });
  });

  it("does not bring a deleted item back", async () => {
    const pc = await connectedDevice();
    pc.save({ id: "a", title: "A" });
    await pc.sync.syncNow();
    const phone = await connectedDevice();
    pc.commit({ action: "delete", id: "a" });
    await pc.sync.syncNow();
    await phone.sync.syncNow();
    await pc.sync.syncNow();
    expect(phone.titles()).toEqual([]);
    expect(pc.titles()).toEqual([]);
  });

  it("keeps what one device added to a project that the other deleted", async () => {
    const pc = await connectedDevice();
    pc.save({ ...blank("project"), id: "p", title: "Dự án" });
    await pc.sync.syncNow();
    const phone = await connectedDevice();
    pc.commit({ action: "delete", id: "p" });
    phone.save({ id: "a", title: "Việc", project: "p" });
    await pc.sync.syncNow();
    await phone.sync.syncNow();
    await pc.sync.syncNow();
    for (const device of [pc, phone])
      expect(device.state().items).toMatchObject([{ id: "a", project: "" }]);
  });

  it("loses nothing when the other device uploads at the same moment", async () => {
    const pc = await connectedDevice();
    const phone = await connectedDevice();
    pc.save({ id: "a", title: "A" });
    phone.save({ id: "b", title: "B" });
    github.beforeWrite = () => phone.sync.syncNow();
    await pc.sync.syncNow();
    await phone.sync.syncNow();
    expect(pc.titles()).toEqual(["A", "B"]);
    expect(phone.titles()).toEqual(["A", "B"]);
  });

  it("keeps an edit made while an upload is under way", async () => {
    const pc = await connectedDevice();
    pc.save({ id: "a", title: "A" });
    github.beforeWrite = () => {
      pc.save({ id: "b", title: "B" });
      pc.sync.localChanged();
    };
    await pc.sync.syncNow();
    expect((await connectedDevice()).titles()).toEqual(["A", "B"]);
  });

  it("lets a new edit win over one from a device whose clock runs ahead", async () => {
    const pc = await connectedDevice();
    pc.save({ id: "a", title: "A" });
    const updatedAt = new Date(Date.now() + 3_600_000).toISOString();
    pc.local.update((data) => ({
      ...data,
      items: [{ ...data.items[0], title: "Từ tương lai", updatedAt }],
    }));
    await pc.sync.syncNow();
    const phone = await connectedDevice();
    phone.save({ id: "a", title: "Sửa sau" });
    await phone.sync.syncNow();
    await pc.sync.syncNow();
    expect(pc.titles()).toEqual(["Sửa sau"]);
  });

  it("uploads nothing when there is nothing new", async () => {
    const pc = await connectedDevice();
    pc.save({ id: "a", title: "A" });
    await pc.sync.syncNow();
    const phone = await connectedDevice();
    const versions = github.versions.length;
    await pc.sync.syncNow();
    await phone.sync.syncNow();
    expect(github.versions).toHaveLength(versions);
  });

  it("reads files above the 1 MB limit of the normal answer", async () => {
    const pc = await connectedDevice();
    pc.save({ id: "a", title: "A", body: "ệ".repeat(400_000) });
    await pc.sync.syncNow();
    expect((await connectedDevice()).state().items[0].body).toHaveLength(
      400_000,
    );
  });
});

describe("when something is wrong", () => {
  it("keeps working offline and catches up later", async () => {
    const pc = await connectedDevice();
    github.offline = true;
    pc.save({ id: "a", title: "Việc" });
    await pc.sync.syncNow();
    expect(pc.sync.state.getState().phase).toBe("retrying");
    expect(pc.titles()).toEqual(["Việc"]);
    github.offline = false;
    await pc.sync.syncNow();
    expect(pc.sync.state.getState()).toMatchObject({
      phase: "synced",
      message: null,
    });
    expect(github.versions.at(-1)).toContain("Việc");
  });

  it.each([
    ["a wrong token", { ...connection, token: "bad" }, /không nhận mã/],
    [
      "an unknown repository",
      { ...connection, repo: "toi/khac" },
      /Không thấy kho/,
    ],
  ])("does not connect with %s", async (_name, wrong, message) => {
    const pc = createDevice();
    await expect(pc.sync.connect(wrong)).rejects.toThrow(message);
    expect(pc.sync.state.getState().repo).toBeNull();
    expect(pc.backend.getItem("personal-os:github")).toBeNull();
  });

  it("refuses a public repository before sending anything", async () => {
    github.isPrivate = false;
    const pc = createDevice();
    pc.save({ id: "a", title: "A" });
    await expect(pc.sync.connect(connection)).rejects.toThrow(/công khai/);
    expect(github.versions).toEqual([]);
  });

  it("explains a token that may only read", async () => {
    github.readOnly = true;
    await expect(createDevice().sync.connect(connection)).rejects.toThrow(
      /Read and write/,
    );
  });

  it.each([
    ["broken", "{hỏng", /bị hỏng/],
    ["newer", '{"app":"personal-os","version":99}', /mới hơn/],
    ["foreign", '{"version":1,"items":[]}', /không đúng định dạng/],
    ["incomplete", '{"app":"personal-os","version":1}', /không đúng định dạng/],
  ])("never overwrites %s data on GitHub", async (_name, raw, message) => {
    const pc = await connectedDevice();
    github.versions.push(raw);
    pc.save({ id: "a", title: "A" });
    await pc.sync.syncNow();
    expect(pc.sync.state.getState().phase).toBe("stopped");
    expect(pc.sync.state.getState().message).toMatch(message);
    expect(github.versions.at(-1)).toBe(raw);
    expect(pc.titles()).toEqual(["A"]);
  });

  it("forgets the token but keeps the data when disconnecting", async () => {
    const pc = await connectedDevice();
    pc.save({ id: "a", title: "Việc" });
    pc.sync.disconnect();
    expect(pc.backend.getItem("personal-os:github")).toBeNull();
    expect(pc.backend.getItem(DATA_KEY)).toContain("Việc");
  });
});

it.each([
  ["toi/du-lieu", "toi/du-lieu"],
  [" https://github.com/toi/du-lieu ", "toi/du-lieu"],
  ["github.com/toi/du.lieu.git", "toi/du.lieu"],
  ["du-lieu", null],
  ["https://example.com/toi/du-lieu", null],
])("reads the repository from %s", (input, expected) => {
  expect(parseRepo(input)).toBe(expected);
});
