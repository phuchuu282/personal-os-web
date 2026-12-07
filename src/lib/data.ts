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
export const stages = ["Todo", "In Progress", "Done"];
export const colors = ["#9687ed", "#57b7a4", "#e3a063", "#729cea"];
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
