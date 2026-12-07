import { useEffect, useRef, useState } from "react";
import locale from "@fullcalendar/core/locales/vi";
import FullCalendar from "@fullcalendar/react";
import grid from "@fullcalendar/daygrid";
import time from "@fullcalendar/timegrid";
import interaction, { Draggable } from "@fullcalendar/interaction";
import Markdown from "react-markdown";
import { ChevronLeft, Ellipsis, Plus, Search, SquarePen } from "lucide-react";
import type { Move } from "../lib/board";
import { blank, day, fmt, type Item, near, shownProject } from "../lib/data";
import { fold, vi } from "../lib/vi";
import { Board } from "./board";
import { Ring } from "./ring";
import { TaskRow, type TaskActions } from "./taskRow";
import { Button } from "./ui/button";

export function Projects({
  items,
  today,
  id,
  pick,
  edit,
  act,
  move,
  color,
  selected,
}: {
  items: Item[];
  today: string;
  /** "" = the first one */
  id: string;
  pick: (id: string) => void;
  edit: (i: Item) => void;
  act: TaskActions;
  move: (m: Move) => void;
  color: (project: string) => string;
  selected?: string;
}) {
  const all = items.filter((i) => i.kind === "project"),
    old = all.filter((i) => i.status === "Archived"),
    [list, toggle] = useState(false),
    p = shownProject(items, id),
    archived = p?.status === "Archived",
    projects = archived ? old : all.filter((i) => i.status !== "Archived"),
    tasks = items.filter((i) => i.kind === "task"),
    own = tasks.filter((i) => i.project === p?.id),
    loose = tasks.filter((i) => !i.project),
    about =
      p && [p.body.trim(), p.date && "Hạn " + fmt(p.date)].filter(Boolean);
  const rows = (some: Item[], project?: Item) => (
    <div className="group">
      {some.map((i) => (
        <TaskRow
          key={i.id}
          task={i}
          project={project?.title}
          color={color(i.project)}
          selected={i.id === selected}
          {...{ today, act }}
        />
      ))}
    </div>
  );
  return (
    <>
      <div className="bar">
        <h1>Dự án</h1>
        {old.length > 0 && (
          <button
            className="link"
            onClick={() => pick(archived ? "" : old[0].id)}
          >
            {archived ? "Dự án hiện tại" : "Đã lưu trữ"}
          </button>
        )}
      </div>
      <div className="projects">
        {projects.map((x) => {
          const t = tasks.filter((i) => i.project === x.id),
            part =
              t.filter((i) => i.status === "Done").length / (t.length || 1);
          return (
            <button
              key={x.id}
              className={x === p ? "chosen" : ""}
              aria-pressed={x === p}
              style={{ "--own": color(x.id) } as React.CSSProperties}
              onClick={() => pick(x.id)}
            >
              <Ring part={part} size={40} width={5} />
              <b>{x.title}</b>
              <small>
                {x.status !== "Active" && !archived && vi(x.status) + " · "}
                {Math.round(100 * part)}% hoàn thành
              </small>
            </button>
          );
        })}
        {!archived && (
          <button className="new" onClick={() => edit(blank("project"))}>
            <Plus />
            <b>Dự án mới</b>
          </button>
        )}
      </div>
      {p && (
        <>
          {!!about?.length && <p className="about">{about.join(" · ")}</p>}
          <div className="bar">
            <div className="segments">
              {["Bảng", "Danh sách"].map((x, j) => (
                <button
                  key={x}
                  className={list === !!j ? "on" : ""}
                  aria-pressed={list === !!j}
                  onClick={() => toggle(!!j)}
                >
                  {x}
                </button>
              ))}
            </div>
            <button
              className="round"
              aria-label={"Sửa dự án " + p.title}
              title="Sửa dự án"
              onClick={() => edit(p)}
            >
              <Ellipsis />
            </button>
          </div>
          {!list ? (
            <Board key={p.id} tasks={own} {...{ today, act, move, selected }} />
          ) : own.length ? (
            rows(own, p)
          ) : (
            <p className="group none">Dự án này chưa có việc.</p>
          )}
        </>
      )}
      {!archived && loose.length > 0 && (
        <>
          <div className="section">
            <h2>Chưa thuộc dự án</h2>
            <button onClick={() => edit(blank("task"))}>Thêm</button>
          </div>
          {rows(loose)}
        </>
      )}
    </>
  );
}

/** The text of a note on one line. */
const preview = (body: string) =>
  body
    .replace(/[#*_`>[\]]|\(https?:[^)]*\)/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);

export function Notes({
  items,
  id,
  pick,
  folder,
  pickFolder,
  alone,
  edit,
}: {
  items: Item[];
  id: string;
  pick: (id: string) => void;
  /** "" = all */
  folder: string;
  pickFolder: (folder: string) => void;
  /** There is room for the list or for one note, not for both. */
  alone: boolean;
  edit: (i: Item) => void;
}) {
  const [q, query] = useState(""),
    all = items.filter((i) => i.kind === "note"),
    notes = all.filter(
      (i) =>
        (!folder || folder === i.folder) &&
        fold(i.title + " " + i.body).includes(fold(q)),
    ),
    n = all.find((i) => i.id === id) ?? (alone ? undefined : notes[0]);
  const article = n && (
    <article className="group pad" key={n.id}>
      <div className="bar">
        <h2>{n.title}</h2>
        <Button variant="outline" onClick={() => edit(n)}>
          <SquarePen />
          Sửa
        </Button>
      </div>
      <small>
        {[n.folder, items.find((i) => i.id === n.project)?.title]
          .filter(Boolean)
          .join(" · ")}
      </small>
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
  );
  if (alone && article)
    return (
      <>
        <button className="link back" onClick={() => pick("")}>
          <ChevronLeft />
          Ghi chú
        </button>
        {article}
      </>
    );
  return (
    <>
      <h1>Ghi chú</h1>
      {all.length > 0 && (
        <>
          <label className="search">
            <Search />
            <input
              type="search"
              aria-label="Tìm ghi chú"
              placeholder="Tìm ghi chú"
              value={q}
              onChange={(e) => query(e.target.value)}
            />
          </label>
          <div className="chips">
            {["", ...new Set(all.map((i) => i.folder))].map((x) => (
              <button
                key={x}
                className={"chip " + (folder === x ? "active" : "")}
                aria-pressed={folder === x}
                onClick={() => pickFolder(x)}
              >
                {x || "Tất cả"}
              </button>
            ))}
          </div>
        </>
      )}
      {notes.length ? (
        <div className="notes">
          <div className="group">
            {notes.map((i) => (
              <button
                key={i.id}
                className={"item " + (i === n ? "selected" : "")}
                onClick={() => pick(i.id)}
              >
                <span className="text">
                  <b>{i.title}</b>
                  <small>{preview(i.body) || i.folder}</small>
                </span>
              </button>
            ))}
          </div>
          {article}
        </div>
      ) : (
        <p className="group none">
          {all.length
            ? "Không tìm thấy ghi chú phù hợp."
            : "Chưa có ghi chú. Bấm + để viết ghi chú đầu tiên."}
        </p>
      )}
    </>
  );
}

export function Calendar({
  items,
  today,
  edit,
  save,
  color,
  dates,
  openDate,
}: {
  items: Item[];
  today: string;
  edit: (i: Item) => void;
  save: (i: Item) => void;
  color: (project: string) => string;
  /** Paydays and the like, only to look at. */
  dates: { id: string; title: string; date: string }[];
  openDate: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null),
    open = items.filter((i) => i.kind === "task" && i.status !== "Done");
  useEffect(() => {
    const d = new Draggable(ref.current!, {
      itemSelector: ".drag",
      eventData: { create: false },
      longPressDelay: 250,
    });
    return () => d.destroy();
  }, []);
  const tinted = (own: string) => ({
    backgroundColor: `color-mix(in srgb, ${own} 26%, var(--card))`,
    borderColor: own,
    textColor: "var(--text)",
  });
  return (
    <>
      <h1>Lịch</h1>
      <div ref={ref} className="chips">
        {open.map((i) => (
          <button
            key={i.id}
            data-id={i.id}
            className="drag chip"
            onClick={() => edit(i)}
          >
            <i style={{ background: color(i.project) }} />
            {i.title}
            {i.date && <small>{near(i.date, today)}</small>}
          </button>
        ))}
      </div>
      {open.length > 0 && (
        <p className="hint">
          Kéo việc vào lịch để dành một giờ làm việc đó. Hạn vẫn giữ nguyên.
        </p>
      )}
      <div className="calendar group">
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
            left: "title",
            center: "timeGridDay,timeGridWeek,dayGridMonth",
            right: "today prev,next",
          }}
          height="100%"
          scrollTime="08:00:00"
          slotMinTime="00:00:00"
          nowIndicator
          dayMaxEvents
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
            else openDate();
          }}
          events={[
            ...items
              .filter((i) => i.kind === "event")
              .map((i) => ({
                id: i.id,
                title: i.title,
                start: i.date + "T" + i.time,
                end: i.date + "T" + i.end,
                ...tinted(color(i.project)),
              })),
            ...items
              .filter((i) => i.kind === "task" && i.date)
              .map((i) => ({
                id: i.id,
                title: "Đến hạn · " + i.title,
                start: i.date,
                allDay: true,
                classNames: i.status === "Done" ? ["strike"] : [],
                ...tinted("#ff9f0a"),
              })),
            ...dates.map(({ id, title, date }) => ({
              id,
              title,
              start: date,
              allDay: true,
              ...tinted("#30b98f"),
            })),
          ]}
        />
      </div>
    </>
  );
}
