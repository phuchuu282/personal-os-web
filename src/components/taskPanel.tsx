import { useState } from "react";
import {
  Calendar,
  Check,
  ChevronsUpDown,
  CircleDashed,
  Flag,
  Layers,
  RotateCcw,
  Star,
  Trash2,
} from "lucide-react";
import { type Item, stages } from "../lib/data";
import { vi } from "../lib/vi";
import { Sheet } from "./sheet";

/**
 * The details of one task, beside the page. Every change is saved at once, so closing
 * the panel never loses anything.
 */
export function TaskPanel({
  task,
  projects,
  update,
  toggle,
  remove,
  close,
}: {
  task: Item;
  projects: Item[];
  update: (changes: Partial<Item>) => void;
  toggle: () => void;
  remove: () => void;
  close: () => void;
}) {
  // A task needs a title, so an empty one stays here and is not saved.
  const [title, write] = useState<string | null>(null),
    done = task.status === "Done",
    label = done ? "Đánh dấu chưa xong" : "Đánh dấu xong";
  const choice = (
    k: "project" | "status" | "priority",
    text: string,
    Icon: typeof Star,
    color: string,
    options: [value: string, text: string][],
  ) => (
    <label className="field">
      <span className="badgeIcon" style={{ background: color }}>
        <Icon />
      </span>
      {text}
      <select value={task[k]} onChange={(e) => update({ [k]: e.target.value })}>
        {options.map(([value, name]) => (
          <option key={value} value={value}>
            {name}
          </option>
        ))}
      </select>
      <ChevronsUpDown />
    </label>
  );
  const named = (values: string[]) =>
    values.map((v): [string, string] => [v, vi(v)]);
  return (
    <Sheet
      title="Chi tiết"
      className="details"
      close={close}
      action={
        <button
          className={"round " + (done ? "glass" : "finish")}
          aria-label={label}
          title={label}
          onClick={toggle}
        >
          {done ? <RotateCcw /> : <Check />}
        </button>
      }
    >
      <div className="fields">
        <textarea
          className="name"
          aria-label="Tiêu đề"
          rows={1}
          value={title ?? task.title}
          onChange={(e) => {
            // It may take several lines on screen, but a title has only one.
            const text = e.target.value.replace(/\n/g, " ");
            write(text);
            if (text.trim()) update({ title: text.trim() });
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing)
              e.currentTarget.blur();
          }}
          onBlur={() => write(null)}
        />
        <div className="group">
          {choice(
            "status",
            "Trạng thái",
            CircleDashed,
            "#0a84ff",
            named(stages),
          )}
          <label className="field">
            <span className="badgeIcon" style={{ background: "#ff453a" }}>
              <Calendar />
            </span>
            Hạn
            <input
              type="date"
              value={task.date}
              onChange={(e) => update({ date: e.target.value })}
            />
          </label>
          {choice(
            "priority",
            "Mức ưu tiên",
            Flag,
            "#ff9f0a",
            named(["Low", "Medium", "High"]),
          )}
          {choice("project", "Dự án", Layers, "#7770f2", [
            ["", "Không có"],
            ...projects.map((p): [string, string] => [p.id, p.title]),
          ])}
          <label className="field">
            <span className="badgeIcon" style={{ background: "#f0b400" }}>
              <Star />
            </span>
            Ưu tiên trong ngày
            <input
              type="checkbox"
              checked={task.focus}
              onChange={(e) => update({ focus: e.target.checked })}
            />
          </label>
        </div>
        <label className="group note">
          <small>Ghi chú công việc</small>
          <textarea
            placeholder="Các bước cần làm, link, điều cần nhớ…"
            value={task.body}
            onChange={(e) => update({ body: e.target.value })}
          />
        </label>
        <button className="group removeTask" onClick={remove}>
          <Trash2 />
          Xóa công việc
        </button>
        <small className="saved">Tự lưu khi bạn viết</small>
      </div>
    </Sheet>
  );
}
