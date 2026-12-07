import { z } from "zod";
import {
  parseData,
  serializeData,
  StorageError,
  type Data,
} from "../storage/format";
import { blank, type Item } from "./data";
import type { Money } from "./money";
import { visibleItems, visibleMoney } from "./workspace";

// The app forbids code made from text (see vite.config.ts), which zod would try.
z.config({ jitless: true });

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  date = z.union([z.iso.date(), z.literal("")]);
/** Reading a file that could contain anything. */
const item = z
  .object({
    id: z.uuid(),
    kind: z.enum(["project", "task", "note", "event"]),
    title: z.string().trim().min(1),
    body: z.string(),
    date,
    project: z.string(),
    status: z.string(),
    priority: z.enum(["Low", "Medium", "High"]),
    time: clock,
    end: clock,
    folder: z.string(),
    focus: z.boolean(),
  })
  .refine(
    (i) =>
      (i.kind === "project"
        ? ["Active", "Paused", "Completed", "Archived"]
        : ["Todo", "In Progress", "Done"]
      ).includes(i.status) &&
      (i.kind !== "event" || (i.date && i.end > i.time)),
  );

const amount = z.number().int().nonnegative().nullable(),
  month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  dayOfMonth = z.number().int().min(1).max(31);
const moneyRecord = z.discriminatedUnion("kind", [
  z.object({
    id: z.literal("salary"),
    kind: z.literal("salary"),
    day: dayOfMonth.nullable(),
    amount,
  }),
  z.object({
    id: z.string().regex(/^period:\d{4}-(0[1-9]|1[0-2])$/),
    kind: z.literal("period"),
    start: z.iso.date(),
    end: z.iso.date(),
    salary: amount,
    spent: amount,
  }),
  z.object({
    id: z.uuid(),
    kind: z.literal("card"),
    name: z.string().trim().min(1),
    day: dayOfMonth,
    from: month,
  }),
  z.object({
    id: z.string().startsWith("bill:"),
    kind: z.literal("bill"),
    card: z.uuid(),
    month,
    amount,
    paid: z.boolean(),
  }),
]);

const order = z.number(),
  deletedAt = z.string().nullable(),
  id = z.string().regex(/^[0-9a-f]{24}$/);
/** The file of "Việc của tôi", as far as it matters here. */
const viecCuaToi = z.object({
  areas: z.array(z.object({ id, name: z.string() })),
  projects: z.array(
    z.object({
      id,
      order,
      deletedAt,
      areaId: z.string(),
      name: z.string().trim().min(1),
      description: z.string(),
      status: z.enum(["active", "paused", "done"]),
      dueDate: date.nullable(),
    }),
  ),
  tasks: z.array(
    z.object({
      id,
      order,
      deletedAt,
      projectId: z.string().nullable(),
      title: z.string().trim().min(1),
      description: z.string(),
      status: z.enum(["todo", "doing", "waiting", "done"]),
      priority: z.enum(["high", "medium", "low"]),
      dueDate: date.nullable(),
      labels: z.array(z.string()),
      checklist: z.array(z.object({ text: z.string(), done: z.boolean() })),
    }),
  ),
});

/** The same id every time, so that moving twice does not make everything double. */
function uuidFrom(hex: string): string {
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    "8" + hex.slice(12, 15),
    "8" + hex.slice(15, 18),
    hex.slice(18) + "000000",
  ].join("-");
}

const lines = (...parts: (string | false | undefined)[]) =>
  parts.filter(Boolean).join("\n\n");

/** What has no place of its own here goes into the description. */
function fromViecCuaToi(data: z.infer<typeof viecCuaToi>): Item[] {
  const areas = new Map(data.areas.map((a) => [a.id, a.name])),
    live = <T extends { order: number; deletedAt: string | null }>(all: T[]) =>
      all.filter((i) => i.deletedAt === null).sort((a, b) => a.order - b.order),
    projects = live(data.projects),
    known = new Set(projects.map((p) => p.id));
  return [
    ...projects.map((p) => ({
      ...blank("project"),
      id: uuidFrom(p.id),
      title: p.name,
      body: lines(
        p.description,
        areas.has(p.areaId) && "Lĩnh vực: " + areas.get(p.areaId),
      ),
      date: p.dueDate ?? "",
      status: { active: "Active", paused: "Paused", done: "Completed" }[
        p.status
      ],
    })),
    ...live(data.tasks).map((t) => ({
      ...blank("task"),
      id: uuidFrom(t.id),
      title: t.title,
      body: lines(
        t.description,
        t.checklist
          .map((c) => `- [${c.done ? "x" : " "}] ${c.text}`)
          .join("\n"),
        t.labels.length > 0 && "Nhãn: " + t.labels.join(", "),
        t.status === "waiting" && "Trạng thái cũ: Chờ",
      ),
      date: t.dueDate ?? "",
      project:
        t.projectId && known.has(t.projectId) ? uuidFrom(t.projectId) : "",
      status: {
        todo: "Todo",
        doing: "In Progress",
        waiting: "In Progress",
        done: "Done",
      }[t.status],
      priority: ({ high: "High", medium: "Medium", low: "Low" } as const)[
        t.priority
      ],
    })),
  ];
}

const wrong = () =>
  new StorageError("File này có mục không đúng định dạng nên không nhập được.");

/**
 * Accepts a backup of this app, the data of Personal OS on the computer (what its
 * address /api/workspace shows), and a backup or data.json of "Việc của tôi".
 */
export function readTransfer(raw: string): Item[] {
  let parsed: Record<string, unknown> | null;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new StorageError(
      "File này không phải file dữ liệu nên không đọc được.",
    );
  }
  if (Array.isArray(parsed?.tasks)) {
    const result = viecCuaToi.safeParse(parsed);
    if (!result.success) throw wrong();
    return fromViecCuaToi(result.data);
  }
  if (parsed?.signedIn === false)
    throw new StorageError(
      "File này trống vì lúc lưu chưa đăng nhập Personal OS. Hãy đăng nhập rồi lưu lại.",
    );
  if (!Array.isArray(parsed?.items))
    throw new StorageError(
      "File này không phải dữ liệu của Personal OS hay Việc của tôi.",
    );
  const result = z
    .array(item)
    .safeParse(
      parsed.app === "personal-os"
        ? visibleItems(parseData(raw, "trong file"))
        : parsed.items,
    );
  if (!result.success) throw wrong();
  const projects = new Set(
    result.data.filter((i) => i.kind === "project").map((i) => i.id),
  );
  return result.data.map((i) =>
    projects.has(i.project) ? i : { ...i, project: "" },
  );
}

/** Salary, periods and cards. Only backups of this app have them. */
export function readMoney(raw: string): Money[] {
  if (JSON.parse(raw)?.app !== "personal-os") return [];
  const result = z
    .array(moneyRecord)
    .safeParse(visibleMoney(parseData(raw, "trong file")));
  if (!result.success) throw wrong();
  return result.data;
}

export function createBackup(data: Data): string {
  return serializeData(
    {
      ...data,
      items: data.items.filter((i) => i.deletedAt === null),
      money: data.money.filter((m) => m.deletedAt === null),
    },
    1,
  );
}
