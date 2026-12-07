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
    focus: false,
  };
}
/** The project on screen: the chosen one, or else the first that is not archived. */
export function shownProject(items: Item[], id: string) {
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
