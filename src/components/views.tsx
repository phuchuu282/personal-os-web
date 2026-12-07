import { vi, fold } from "../lib/vi";
import locale from "@fullcalendar/core/locales/vi";
import { useState } from "react";
import { Board } from "./board";
import type { Move } from "../lib/board";
import FullCalendar from "@fullcalendar/react";
import grid from "@fullcalendar/daygrid";
import time from "@fullcalendar/timegrid";
import interaction, { Draggable } from "@fullcalendar/interaction";
import { useEffect, useRef } from "react";
import Markdown from "react-markdown";
import {
  Plus,
  MoreHorizontal,
  Search,
  Folder,
  NotebookPen,
} from "lucide-react";
import { type Item, blank, day, fmt, colors } from "../lib/data";
import { dong, type Due } from "../lib/money";
import { Button } from "./ui/button";
type Props = {
  items: Item[];
  edit: (i: Item) => void;
  save: (i: Item) => void;
};
export function Projects({
  items,
  edit,
  move,
  selected,
}: Omit<Props, "save"> & { move: (m: Move) => void; selected?: string }) {
  const [archived, archive] = useState(false),
    projects = items.filter(
      (i) => i.kind === "project" && (i.status === "Archived") === archived,
    ),
    [id, set] = useState(projects[0]?.id),
    [list, toggle] = useState(false),
    p = projects.find((i) => i.id === id) ?? projects[0],
    tasks = items.filter((i) => i.kind === "task" && i.project === p?.id);
  return (
    <>
      <div className="bar">
        <h1>Dự án</h1>
        <Button onClick={() => edit(blank("project"))}>
          <Plus />
          Thêm dự án
        </Button>
      </div>
      <div className="wrap">
        <button
          className={"chip " + (!archived ? "active" : "")}
          onClick={() => archive(false)}
        >
          Dự án hiện tại
        </button>
        <button
          className={"chip " + (archived ? "active" : "")}
          onClick={() => archive(true)}
        >
          Đã lưu trữ
        </button>
      </div>
      {!projects.length && (
        <p>
          {archived
            ? "Chưa có dự án lưu trữ."
            : "Tạo dự án đầu tiên để bắt đầu."}
        </p>
      )}
      <div className="tiles">
        {projects.map((x, j) => {
          const t = items.filter(
              (i) => i.kind === "task" && i.project === x.id,
            ),
            n = Math.round(
              (100 * t.filter((i) => i.status === "Done").length) /
                (t.length || 1),
            );
          return (
            <button
              key={x.id}
              className={"card text-left " + (p === x ? "selected" : "")}
              onClick={() => set(x.id)}
            >
              {x.title}
              <small>
                {vi(x.status)} · {n}% hoàn thành
              </small>
              <div className="track">
                <div style={{ width: n + "%", background: colors[j % 4] }} />
              </div>
            </button>
          );
        })}
      </div>
      {p && (
        <>
          <div className="bar">
            <h2>{p.title}</h2>
            <Button variant="outline" onClick={() => edit(p)}>
              Sửa dự án <MoreHorizontal />
            </Button>
          </div>
          <p className="whitespace-pre-line">
            {[p.body, p.date && "Hạn " + fmt(p.date)]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <div className="bar">
            <div>
              {["Bảng", "Danh sách"].map((x, j) => (
                <button
                  key={x}
                  className={"chip " + (list === !!j ? "active" : "")}
                  onClick={() => toggle(!!j)}
                >
                  {x}
                </button>
              ))}
            </div>
            <Button onClick={() => edit({ ...blank("task"), project: p.id })}>
              <Plus />
              Thêm việc
            </Button>
          </div>
          {list ? (
            tasks.map((i) => (
              <button
                key={i.id}
                className={"row " + (i.id === selected ? "active" : "")}
                onClick={() => edit(i)}
              >
                {i.title}
                <small>
                  {vi(i.status)} · {fmt(i.date)}
                </small>
              </button>
            ))
          ) : (
            <Board
              key={p.id}
              tasks={tasks}
              edit={edit}
              move={move}
              selected={selected}
            />
          )}
        </>
      )}
      {!archived && (
        <>
          <h2 className="mt-8">Việc chưa thuộc dự án</h2>
          {items
            .filter((i) => i.kind === "task" && !i.project)
            .map((i) => (
              <button
                key={i.id}
                className={"row " + (i.id === selected ? "active" : "")}
                onClick={() => edit(i)}
              >
                {i.title}
                <small>
                  {vi(i.status)} · {fmt(i.date)}
                </small>
              </button>
            ))}
          <Button
            variant="outline"
            className="mt-3"
            onClick={() => edit(blank("task"))}
          >
            Thêm việc cá nhân
          </Button>
        </>
      )}
    </>
  );
}
export function Notes({ items, edit }: Omit<Props, "save">) {
  const [q, set] = useState(""),
    [folder, f] = useState(""),
    [id, pick] = useState(""),
    all = items.filter((i) => i.kind === "note"),
    notes = all.filter(
      (i) =>
        (!folder || folder === i.folder) &&
        fold(i.title + " " + i.body).includes(fold(q)),
    ),
    n = notes.find((i) => i.id === id) ?? notes[0];
  return (
    <>
      <div className="bar">
        <h1>Ghi chú</h1>
        <Button
          onClick={() =>
            edit({ ...blank("note"), folder: folder || "Cá nhân" })
          }
        >
          <Plus />
          Thêm ghi chú
        </Button>
      </div>
      <label className="search">
        <Search />
        <input
          placeholder="Tìm ghi chú"
          value={q}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <div className="wrap">
        {["", ...new Set(all.map((i) => i.folder))].map((x) => (
          <button
            key={x}
            className={"chip " + (folder === x ? "active" : "")}
            onClick={() => f(x)}
          >
            <Folder />
            {x || "Tất cả thư mục"}
          </button>
        ))}
      </div>
      <div className="notes">
        <div>
          {notes.map((i) => (
            <button
              className={"row " + (i === n ? "active" : "")}
              key={i.id}
              onClick={() => pick(i.id)}
            >
              {i.title}
            </button>
          ))}
        </div>
        {n ? (
          <article className="card">
            <div className="bar">
              <h2>{n.title}</h2>
              <Button variant="outline" onClick={() => edit(n)}>
                <NotebookPen />
                Sửa
              </Button>
            </div>
            <small>{items.find((i) => i.id === n.project)?.title}</small>
            <div className="markdown">
              <Markdown
                skipHtml
                components={{
                  img: () => null,
                  a: ({ href, children }) => (
                    <a href={href} target="_blank" rel="noreferrer">
                      {children}
                    </a>
                  ),
                }}
              >
                {n.body}
              </Markdown>
            </div>
          </article>
        ) : (
          <p>Không tìm thấy ghi chú phù hợp.</p>
        )}
      </div>
    </>
  );
}
export function Calendar({
  items,
  edit,
  save,
  dues,
  openDue,
}: Props & { dues: Due[]; openDue: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const d = new Draggable(ref.current!, {
      itemSelector: ".drag",
      eventData: { create: false },
    });
    return () => d.destroy();
  }, []);
  return (
    <>
      <div className="bar">
        <h1>Lịch</h1>
        <Button onClick={() => edit(blank("event"))}>
          <Plus />
          Thêm sự kiện
        </Button>
      </div>
      <p>
        Kéo công việc vào lịch để dành một giờ thực hiện. Hạn hoàn thành vẫn giữ
        nguyên.
      </p>
      <div ref={ref} className="wrap">
        {items
          .filter((i) => i.kind === "task" && i.status !== "Done")
          .map((i) => (
            <button
              key={i.id}
              data-id={i.id}
              className="drag chip"
              onClick={() => edit(i)}
            >
              {i.title}
            </button>
          ))}
      </div>
      <div className="calendar">
        <FullCalendar
          plugins={[grid, time, interaction]}
          locale={locale}
          buttonHints={{
            prev: "Trước",
            next: "Tiếp",
            today: "Hôm nay",
            day: "Xem ngày",
            week: "Xem tuần",
            month: "Xem tháng",
          }}
          // A week does not fit on a phone.
          initialView={innerWidth > 640 ? "timeGridWeek" : "timeGridDay"}
          headerToolbar={{
            left: "prev,next today",
            center: "title",
            right: "timeGridDay,timeGridWeek,dayGridMonth",
          }}
          height="62vh"
          scrollTime="08:00:00"
          slotMinTime="00:00:00"
          droppable
          drop={(a) => {
            const t = items.find((i) => i.id === a.draggedEl.dataset.id);
            if (t) {
              const h = a.allDay ? "10:00" : a.dateStr.slice(11, 16);
              save({
                ...blank("event"),
                title: "Tập trung · " + t.title,
                project: t.project,
                date: day(0, a.date),
                time: h,
                end:
                  h >= "23:00"
                    ? "23:59"
                    : String(+h.slice(0, 2) + 1).padStart(2, "0") + h.slice(2),
              });
            }
          }}
          dateClick={(a) =>
            edit({
              ...blank("event"),
              date: day(0, a.date),
              ...(!a.allDay
                ? {
                    time: a.dateStr.slice(11, 16),
                    end:
                      a.date.getHours() === 23
                        ? "23:59"
                        : String(a.date.getHours() + 1).padStart(2, "0") +
                          ":00",
                  }
                : {}),
            })
          }
          eventClick={(a) => {
            const i = items.find((i) => i.id === a.event.id);
            if (i) edit(i);
            else openDue();
          }}
          events={items
            .filter((i) => ["task", "event"].includes(i.kind) && i.date)
            .map((i) =>
              i.kind === "task"
                ? {
                    id: i.id,
                    title: "Đến hạn · " + i.title,
                    start: i.date,
                    allDay: true,
                    color: "#98612e",
                  }
                : {
                    id: i.id,
                    title: i.title,
                    start: i.date + "T" + i.time,
                    end: i.date + "T" + i.end,
                    color: "#6258b6",
                  },
            )
            .concat(
              dues.map(({ card, bill, date }) => ({
                id: bill.id,
                title:
                  "Đóng " +
                  card.name +
                  (bill.amount === null ? "" : " · " + dong(bill.amount)),
                start: date,
                allDay: true,
                color: "#a8434d",
              })),
            )}
        />
      </div>
    </>
  );
}
