import { useState } from "react";
import { Check, Trash2, X } from "lucide-react";
import { type Item, stages } from "../lib/data";
import { vi } from "../lib/vi";
import { Button } from "./ui/button";

/**
 * The details of one task, beside the page. Every change is saved at once, so closing
 * the panel never loses anything.
 */
export function TaskPanel({
  task,
  projects,
  error,
  update,
  remove,
  close,
}: {
  task: Item;
  projects: Item[];
  error: string;
  update: (changes: Partial<Item>) => void;
  remove: () => void;
  close: () => void;
}) {
  // A task needs a title, so an empty one stays here and is not saved.
  const [title, write] = useState<string | null>(null),
    done = task.status === "Done";
  const choice = (
    k: "project" | "status" | "priority",
    label: string,
    options: [value: string, text: string][],
  ) => (
    <label>
      {label}
      <select value={task[k]} onChange={(e) => update({ [k]: e.target.value })}>
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
  const named = (values: string[]) =>
    values.map((v): [string, string] => [v, vi(v)]);
  return (
    <section className="assistant details" aria-label="Chi tiết công việc">
      <header>
        <button
          className={"check " + (done ? "done" : "")}
          aria-label={"Đổi trạng thái " + task.title}
          onClick={() => update({ status: done ? "Todo" : "Done" })}
        >
          {done && <Check />}
        </button>
        <strong>Chi tiết công việc</strong>
        <span className="grow" />
        <Button
          size="icon"
          variant="ghost"
          aria-label="Xóa công việc"
          title="Xóa công việc"
          onClick={remove}
        >
          <Trash2 />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          aria-label="Đóng chi tiết"
          title="Đóng chi tiết"
          onClick={close}
        >
          <X />
        </Button>
      </header>
      {error && <p role="alert">{error}</p>}
      <div className="fields">
        <input
          className="name"
          aria-label="Tiêu đề"
          value={title ?? task.title}
          onChange={(e) => {
            write(e.target.value);
            const next = e.target.value.trim();
            if (next) update({ title: next });
          }}
          onBlur={() => write(null)}
        />
        <div className="pair">
          {choice("status", "Trạng thái", named(stages))}
          {choice("priority", "Mức ưu tiên", named(["Low", "Medium", "High"]))}
          <label>
            Hạn hoàn thành
            <input
              type="date"
              value={task.date}
              onChange={(e) => update({ date: e.target.value })}
            />
          </label>
          {choice("project", "Dự án", [
            ["", "Không thuộc dự án"],
            ...projects.map((p): [string, string] => [p.id, p.title]),
          ])}
        </div>
        <label>
          <input
            type="checkbox"
            checked={task.focus}
            onChange={(e) => update({ focus: e.target.checked })}
          />{" "}
          Ưu tiên việc này vào ngày đến hạn
        </label>
        <label className="note">
          Ghi chú công việc
          <textarea
            placeholder="Các bước cần làm, link, điều cần nhớ…"
            value={task.body}
            onChange={(e) => update({ body: e.target.value })}
          />
        </label>
      </div>
      <small className="disclaimer">Tự lưu khi bạn viết</small>
    </section>
  );
}
