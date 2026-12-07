export function day(offset = 0, date = new Date()) {
  const d = new Date(date);
  d.setDate(d.getDate() + offset);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export const fmt = (s: string) =>
  s
    ? new Date(s + "T12:00").toLocaleDateString("vi-VN", {
        month: "short",
        day: "numeric",
      })
    : "Không có hạn";
/** Like fmt, but in words for the days around today. */
export const near = (date: string, today: string) => {
  const around = (n: number) => day(n, new Date(today + "T12:00"));
  return date === today
    ? "Hôm nay"
    : date === around(1)
      ? "Ngày mai"
      : date === around(-1)
        ? "Hôm qua"
        : fmt(date);
};
export const stages = ["Todo", "In Progress", "Done"];
export const colors = ["#8b86ff", "#30b98f", "#ff9f0a", "#3f9bff"];
export type Item = {
  id: string;
  kind: "task" | "project" | "event" | "note";
  title: string;
  body: string;
  /** "YYYY-MM-DD". Tasks and projects may have none: "". */
  date: string;
  /** "" = none */
  project: string;
  status: string;
  priority: "Low" | "Medium" | "High";
  time: string;
  end: string;
  folder: string;
  /** Tasks of a project can be put together under a name; "" = none. */
  group: string;
  focus: boolean;
};
export function blank(kind: Item["kind"]): Item {
  return {
    kind,
    id: "",
    title: "",
    body: "",
    date: day(),
    project: "",
    status: kind === "project" ? "Active" : "Todo",
    priority: "Medium",
    time: "10:00",
    end: "11:00",
    folder: "Cá nhân",
    group: "",
    focus: false,
  };
}
/** Chosen instead of a project: the tasks that belong to none. */
export const LOOSE = "loose";
/** The project on screen: the chosen one, or else the first that is not archived. */
function shownProject(items: Item[], id: string) {
  const projects = items.filter((i) => i.kind === "project");
  return (
    projects.find((p) => p.id === id) ??
    projects.find((p) => p.status !== "Archived")
  );
}
export const phaseOf = (now: Date) =>
  now.getHours() < 12
    ? "morning"
    : now.getHours() < 18
      ? "afternoon"
      : "evening";

const shades = [
  "#f9ea8f",
  "#ffc88f",
  "#e3b6e3",
  "#b4e8d0",
  "#c9bfe8",
  "#b8dcf7",
  "#f7b9b4",
  "#cfe3a1",
];
/** The groups of these tasks, as they first come up, each with its own shade. */
export function groupsOf(tasks: Item[]): Map<string, string> {
  const names = [...new Set(tasks.map((i) => i.group))].filter(Boolean),
    // By name, so that moving tasks around does not change the shades.
    sorted = [...names].sort();
  return new Map(
    names.map((g) => [g, shades[sorted.indexOf(g) % shades.length]]),
  );
}
/** Whole days from today until then. */
export const daysUntil = (date: string, today: string) =>
  Math.round((Date.parse(date) - Date.parse(today)) / 864e5);

/** What the page shows of all tasks. */
export interface Place {
  /** "" = the first one, LOOSE = tasks without one */
  project: string;
  /** "" = all */
  group: string;
  /** Only what is done. */
  done: boolean;
}

/** The tasks of a place, before its group is looked at. */
export function lookUp(items: Item[], place: Place) {
  const tasks = items.filter((i) => i.kind === "task"),
    chosen = shownProject(items, place.project),
    loose = tasks.filter((i) => !i.project),
    project =
      place.project === LOOSE || (!chosen && loose.length) ? undefined : chosen;
  return {
    project,
    loose,
    own: project ? tasks.filter((i) => i.project === project.id) : loose,
  };
}
