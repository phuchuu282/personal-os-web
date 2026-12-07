import { vi, fold } from "./lib/vi";
import { useEffect, useState, useRef } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Sun,
  Layers,
  CalendarDays,
  Notebook,
  Sparkles,
  Settings,
  Search,
  PanelRight,
  Menu,
  Plus,
  X,
  ArrowUp,
  ArrowRight,
  Clock3,
  Check,
  Star,
  ChevronRight,
  TriangleAlert,
  ListChecks,
  CalendarClock,
  ChartNoAxesColumn,
  Orbit,
  Trash2,
  Sunrise,
  SquarePen,
  CornerDownLeft,
  PanelLeftClose,
  Wallet,
} from "lucide-react";
import { type Item, blank, day, fmt, colors, stages } from "./lib/data";
import { Projects, Notes, Calendar } from "./components/views";
import { MoneyReminders, Spending } from "./components/spending";
import { SyncDialog, SyncLabel } from "./components/sync";
import { TaskPanel } from "./components/taskPanel";
import { TransferDialog } from "./components/transfer";
import Landscape from "./components/landscape";
import { Button } from "./components/ui/button";
import { changedFields, loadDraft, type Draft, storeDraft } from "./lib/draft";
import { useLayer, usePage } from "./lib/history";
import { yearOfDues } from "./lib/money";
import { useSync, useWorkspace, workspace } from "./store";
const SPENDING = "Chi tiêu",
  ASSISTANT = "Trợ lý AI",
  pages = ["Hôm nay", "Dự án", "Lịch", "Ghi chú", SPENDING, ASSISTANT],
  icons = [Sun, Layers, CalendarDays, Notebook, Wallet, Sparkles],
  // Dialogs are known by their titles.
  SETTINGS = "Cài đặt",
  SEARCH = "Tìm kiếm và lệnh",
  DELETE = "Xóa mục",
  UNSAVED = "Chưa lưu thay đổi",
  SYNC = "Đồng bộ qua GitHub",
  TRANSFER = "Sao lưu và chuyển dữ liệu",
  LIMIT =
    "Mỗi ngày có tối đa ba việc ưu tiên. Hãy bỏ chọn một việc khác trước.";
function Icon({
  label,
  click,
  children,
}: {
  label: string;
  click: () => void;
  children: React.ReactNode;
}) {
  return (
    <Button
      size="icon"
      variant="ghost"
      aria-label={label}
      title={label}
      onClick={click}
    >
      {children}
    </Button>
  );
}
export default function App() {
  const failed = useWorkspace((s) => s.failed);
  if (failed)
    return (
      <main className="auth">
        <section>
          <div className="brand">
            <Orbit />
            Personal OS
          </div>
          <h1>Không mở được dữ liệu</h1>
          <p>
            {failed} Dữ liệu cũ vẫn còn nguyên trong trình duyệt, app không ghi
            đè lên.
          </p>
          <Button className="mt-5" onClick={() => location.reload()}>
            Thử lại
          </Button>
        </section>
      </main>
    );
  return <Workspace />;
}
function Workspace() {
  const items = useWorkspace((s) => s.items),
    money = useWorkspace((s) => s.money),
    name = useWorkspace((s) => s.name),
    savedLight = useWorkspace((s) => s.light),
    connected = useSync((s) => s.repo !== null);
  const [page, nav] = usePage(pages),
    [panel, show] = useState(innerWidth >= 1150),
    // The task whose details take the place of the assistant.
    [taskId, select] = useState(""),
    [menu, toggle] = useState(false),
    // Something was being written when the app closed: go on there.
    [restored] = useState(loadDraft),
    [modal, open] = useState(restored ? "edit" : ""),
    [{ item: draft, original }, begin] = useState<Draft>(
      () =>
        restored ?? {
          item: blank("task"),
          original: blank("task"),
        },
    ),
    write = (item: Item) => begin({ item, original }),
    [profile, preview] = useState({ name, light: savedLight }),
    [q, query] = useState(""),
    [prompt, type] = useState(""),
    [chat, talk] = useState<string[]>([]),
    [error, warn] = useState(""),
    [now, tick] = useState(() => new Date()),
    bottom = useRef<HTMLDivElement>(null);
  const task = items.find((i) => i.id === taskId && i.kind === "task"),
    /** Below this width the panel covers the page. */
    covered = () => innerWidth < 1150 && (panel || !!task);
  const light = modal === SETTINGS ? profile.light : savedLight,
    writing = ["edit", DELETE, UNSAVED].includes(modal),
    changes = changedFields(draft, original),
    unsaved = writing && changes.length > 0,
    latest = items.find((i) => i.id === draft.id),
    // Another device or tab changed the very fields that are being edited here.
    clash =
      !!latest &&
      changes.some((k) => latest[k] !== original[k] && latest[k] !== draft[k]);

  useEffect(() => {
    const timer = setInterval(() => tick(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    storeDraft(unsaved ? { item: draft, original } : null);
  }, [unsaved, draft, original]);
  useEffect(() => {
    document.documentElement.classList.toggle("light", light);
    document
      .querySelector("meta[name=theme-color]")
      ?.setAttribute("content", light ? "#f3f4f8" : "#17181d");
    // public/theme.js uses it before the app starts.
    localStorage.setItem("personal-os:theme", light ? "light" : "dark");
  }, [light]);
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "nearest" });
  }, [chat]);
  const go = (p: string) => {
      nav(p);
      toggle(false);
      open("");
      select("");
      if (innerWidth < 1150) show(false);
    },
    closeTask = () => {
      warn("");
      select("");
      if (innerWidth < 1150) show(false);
    },
    assist = (visible: boolean) => {
      select("");
      show(visible);
    },
    edit = (i: Item) => {
      warn("");
      if (i.kind === "task" && i.id) {
        select(i.id);
        open("");
        return;
      }
      begin({ item: i, original: i });
      open("edit");
    },
    settings = () => {
      preview({ name, light: savedLight });
      open(SETTINGS);
    },
    palette = () => {
      query("");
      open(SEARCH);
    },
    commit = (change: Parameters<typeof workspace.commit>[0]) => {
      const problem = workspace.commit(change);
      warn(problem ?? "");
      if (!problem) open("");
    },
    save = (i: Item) =>
      commit({
        action: "save",
        item: { ...i, id: i.id || crypto.randomUUID() },
      }),
    /** Returns false when something stays open. */
    close = () => {
      warn("");
      const next =
        modal === DELETE && draft.id === taskId
          ? ""
          : modal === DELETE || modal === UNSAVED
            ? "edit"
            : modal === "edit" && unsaved
              ? UNSAVED
              : "";
      open(next);
      return !next;
    },
    closeTop = () => {
      // The panel may still be open below the dialog.
      if (modal) return close() && !covered();
      toggle(false);
      assist(false);
      return true;
    };
  useLayer(!!modal || menu || covered(), closeTop);
  useEffect(() => {
    function keydown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (!unsaved) palette();
        else if (modal === "edit") close();
        return;
      }
      if (e.key === "Escape") {
        if (!modal) {
          toggle(false);
          if (task) closeTask();
          else show(false);
        }
        return;
      }
      if (
        modal ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)
      )
        return;
      if (e.key === "n") {
        e.preventDefault();
        edit(blank("task"));
      }
      if (e.key === "a") assist(!!task || !panel);
      if (/^[1-6]$/.test(e.key)) go(pages[+e.key - 1]);
    }
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  });
  const today = day(0, now),
    projects = items.filter((i) => i.kind === "project"),
    archived = new Set(
      projects.filter((i) => i.status === "Archived").map((i) => i.id),
    ),
    tasks = items.filter((i) => i.kind === "task"),
    current = tasks.filter((i) => i.date && !archived.has(i.project)),
    due = current.filter((i) => i.date === today),
    late = current.filter((i) => i.date < today && i.status !== "Done"),
    focus = due.filter((i) => i.focus),
    left = due.filter((i) => i.status !== "Done"),
    events = items
      .filter((i) => i.kind === "event" && i.date >= today)
      .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)),
    schedule = events.filter((i) => i.date === today),
    color = (i: Item) =>
      colors[projects.findIndex((p) => p.id === i.project) % 4] || "#9293aa",
    project = (i: Item) => projects.find((p) => p.id === i.project)?.title,
    full = page === ASSISTANT,
    brief =
      "Hôm nay bạn còn " +
      left.length +
      " việc cần làm và " +
      schedule.length +
      " sự kiện. " +
      (late.length ? late.length + " việc đã quá hạn. " : "") +
      (focus.find((i) => i.status !== "Done")
        ? "Hãy bắt đầu với “" +
          focus.find((i) => i.status !== "Done")!.title +
          "”."
        : "Hãy chọn việc ưu tiên tiếp theo.");
  const prompts = [
    "Lên kế hoạch hôm nay",
    "Xem việc quá hạn",
    "Tóm tắt tiến độ dự án",
    "Lên kế hoạch tuần này",
  ];
  function ask(s: string) {
    if (!s.trim()) return;
    const a = fold(s),
      lines = (arr: Item[]) =>
        arr.map((i) => "• " + i.title + " · " + fmt(i.date)).join("\n") ||
        "Không có việc cần xử lý.",
      reply = /qua han|tre han|overdue/.test(a)
        ? lines(late)
        : /du an|project/.test(a)
          ? projects
              .map((p) => {
                const t = tasks.filter((i) => i.project === p.id);
                return (
                  p.title +
                  " · " +
                  t.filter((i) => i.status === "Done").length +
                  "/" +
                  t.length +
                  " việc đã xong"
                );
              })
              .join("\n") || "Chưa có dự án."
          : /tuan|week/.test(a)
            ? lines(
                current
                  .filter(
                    (i) =>
                      i.date >= today &&
                      i.date < day(7, now) &&
                      i.status !== "Done",
                  )
                  .sort((a, b) => a.date.localeCompare(b.date)),
              )
            : /ngay|hom nay|ke hoach|day|brief|plan/.test(a)
              ? brief +
                "\n\n" +
                lines(
                  [...left].sort((a, b) => Number(b.focus) - Number(a.focus)),
                ) +
                "\n" +
                schedule.map((i) => i.time + "  " + i.title).join("\n")
              : "Bản thử chỉ hỗ trợ các câu hỏi gợi ý. Dữ liệu vẫn được giữ nguyên.";
    talk((c) => [...c, s, reply]);
    type("");
    assist(true);
  }
  const assistant = (
    <section className={"assistant " + (full ? "full" : "")}>
      <header>
        <Sparkles className="purple" />
        <strong>Trợ lý AI</strong>
        <span className="badge">Bản thử</span>
        <span className="grow" />
        <Icon label="Xóa hội thoại" click={() => talk([])}>
          <SquarePen />
        </Icon>
        {!full && (
          <Icon label="Đóng trợ lý" click={() => show(false)}>
            <X />
          </Icon>
        )}
      </header>
      <div className="conversation">
        <div className="orb">
          <Sparkles />
        </div>
        <h2>Mình có thể giúp gì?</h2>
        <p>Chọn một gợi ý để xem thông tin trong không gian này.</p>
        {prompts.map((s, j) => {
          const I = [Sunrise, ListChecks, ChartNoAxesColumn, CalendarClock][j];
          return (
            <button className="suggest" key={s} onClick={() => ask(s)}>
              <I />
              {s}
              <ArrowRight />
            </button>
          );
        })}
        {chat.map((s, j) => (
          <div key={j} className={"bubble " + (j % 2 ? "" : "mine")}>
            {s}
          </div>
        ))}
        <div ref={bottom} />
      </div>
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          ask(prompt);
        }}
      >
        <textarea
          aria-label="Hỏi trợ lý"
          placeholder="Hỏi về lịch và công việc…"
          value={prompt}
          onChange={(e) => type(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              ask(prompt);
            }
          }}
        />
        <div className="flex items-center gap-2">
          <Layers /> Trên máy này
          <span className="grow" />
          <Button size="icon" aria-label="Gửi" disabled={!prompt.trim()}>
            <ArrowUp />
          </Button>
        </div>
      </form>
      <small className="disclaimer">
        Phản hồi theo mẫu · Chưa kết nối OpenAI
      </small>
    </section>
  );
  const row = (i: Item, rank = 0) => (
    <div key={i.id} className={"task " + (rank ? "rank" : "")}>
      {rank ? (
        <b>0{rank}</b>
      ) : (
        <button
          className={"check " + (i.status === "Done" ? "done" : "")}
          aria-label={"Đổi trạng thái " + i.title}
          onClick={() =>
            save({ ...i, status: i.status === "Done" ? "Todo" : "Done" })
          }
        >
          {i.status === "Done" && <Check />}
        </button>
      )}
      <button
        className={"title " + (i.status === "Done" ? "strike" : "")}
        onClick={() => edit(i)}
      >
        {i.title}
      </button>
      {i.date && i.date < today && <small className="red">{fmt(i.date)}</small>}
      <span className="tag">
        <i style={{ background: color(i) }} />
        {project(i) || "Chưa phân loại"}
      </span>
      {rank ? (
        <ChevronRight />
      ) : (
        <ChartNoAxesColumn
          aria-label={vi(i.priority)}
          style={{
            color:
              i.priority === "High"
                ? "#d96c75"
                : i.priority === "Medium"
                  ? "#dfaa69"
                  : "#9698a4",
          }}
        />
      )}
    </div>
  );
  const overview = (
    <>
      <div className="eyebrow">
        {now.toLocaleDateString("vi-VN", {
          weekday: "long",
          month: "long",
          day: "numeric",
        })}
      </div>
      <div className="bar greeting">
        <h1>
          {now.getHours() < 12
            ? "Chào buổi sáng"
            : now.getHours() < 18
              ? "Chào buổi chiều"
              : "Chào buổi tối"}
          , {name.trim() || "bạn"}
        </h1>
        <Button onClick={() => edit(blank("task"))}>
          <Plus />
          Thêm việc
        </Button>
      </div>
      {!items.length && (
        <section className="card start">
          <h2>Bắt đầu</h2>
          <p>
            Chuyển dữ liệu từ app cũ sang, rồi kết nối để máy tính và điện thoại
            dùng chung. Hoặc thêm ngay việc đầu tiên.
          </p>
          <div className="wrap">
            <Button variant="outline" onClick={() => open(TRANSFER)}>
              Chuyển dữ liệu cũ
            </Button>
            {!connected && (
              <Button variant="outline" onClick={() => open(SYNC)}>
                Kết nối GitHub
              </Button>
            )}
          </div>
        </section>
      )}
      <section className="brief">
        <Landscape />
        <h3>
          <Sparkles />
          Tổng quan hôm nay <span className="badge">Bản thử</span>
        </h3>
        <p>{brief}</p>
        <button onClick={() => ask("Lên kế hoạch hôm nay")}>
          Xem kế hoạch trong ngày <ArrowRight />
        </button>
      </section>
      <MoneyReminders money={money} today={today} open={() => go(SPENDING)} />
      <div className="bar">
        <h2>
          <Star className="gold" />
          Việc ưu tiên
        </h2>
        <small>
          Đã xong {focus.filter((i) => i.status === "Done").length}/
          {focus.length}
        </small>
      </div>
      <div className="priorities">
        {focus.map((i, j) => row(i, j + 1))}
        {focus.length < 3 && (
          <button
            className="chip"
            onClick={() => edit({ ...blank("task"), focus: true })}
          >
            <Plus />
            Thêm việc ưu tiên
          </button>
        )}
      </div>
      <div className="split">
        <section>
          <div className="bar">
            <h2>
              <ListChecks />
              Công việc hôm nay <em>{left.length}</em>
            </h2>
            <Icon label="Thêm công việc" click={() => edit(blank("task"))}>
              <Plus />
            </Icon>
          </div>
          {due.map((i) => row(i))}
          <button className="add" onClick={() => edit(blank("task"))}>
            <Plus />
            Thêm công việc
          </button>
          {!!late.length && (
            <>
              <h3 className="red overdue">
                <TriangleAlert />
                Quá hạn · {late.length}
              </h3>
              {late.map((i) => row(i))}
            </>
          )}
        </section>
        <section>
          <div className="bar">
            <h2>
              <Clock3 />
              Lịch trình
            </h2>
            <Icon label="Mở lịch" click={() => go("Lịch")}>
              <ArrowRight />
            </Icon>
          </div>
          {(schedule.length ? schedule : events.slice(0, 4)).map((i) => (
            <button
              key={i.id}
              className="event"
              style={{ borderColor: color(i) }}
              onClick={() => edit(i)}
            >
              {i.title}
              <small>
                {i.date !== today && fmt(i.date) + " · "}
                {i.time} – {i.end}
              </small>
            </button>
          ))}
          {!events.length && <p>Chưa có sự kiện sắp tới.</p>}
          <button className="add" onClick={() => edit(blank("event"))}>
            <Plus />
            Thêm sự kiện
          </button>
        </section>
      </div>
    </>
  );
  const kind = draft.kind;
  const field = (
    k: keyof Item,
    label: string,
    options?: string[],
    input = "text",
  ) => (
    <label>
      {label}
      {options ? (
        <select
          value={String(draft[k])}
          onChange={(e) => write({ ...draft, [k]: e.target.value })}
        >
          {options.map((v) => (
            <option key={v} value={v}>
              {k === "project"
                ? projects.find((p) => p.id === v)?.title || "Không thuộc dự án"
                : vi(v)}
            </option>
          ))}
        </select>
      ) : (
        <input
          required={k !== "date" || kind === "event"}
          autoFocus={k === "title" && !draft.id}
          type={input}
          value={String(draft[k])}
          onChange={(e) => write({ ...draft, [k]: e.target.value })}
        />
      )}
    </label>
  );
  const invalid =
      !draft.title.trim() ||
      (kind === "note" && !draft.folder.trim()) ||
      (kind === "event" && (!draft.date || draft.end <= draft.time)),
    crowded = (task: Item) =>
      task.focus &&
      tasks.filter((i) => i.focus && i.date === task.date && i.id !== task.id)
        .length >= 3,
    limit = kind === "task" && crowded(draft),
    updateTask = (changes: Partial<Item>) => {
      // Start from what is saved, not from what is on screen.
      const own = workspace.getState().items.find((i) => i.id === taskId);
      if (!own) return;
      const item = { ...own, ...changes };
      if (("focus" in changes || "date" in changes) && crowded(item))
        return warn(LIMIT);
      save(item);
    },
    saveDraft = () => {
      if (invalid || limit) return open("edit");
      const item = { ...draft, title: draft.title.trim() };
      // Fields that were not touched here keep what other devices made of them.
      save(
        latest
          ? {
              ...latest,
              ...Object.fromEntries(changes.map((k) => [k, item[k]])),
            }
          : item,
      );
    };
  const commands = [
    ...pages.map((s) => ({ label: s, run: () => go(s) })),
    { label: SETTINGS, run: settings },
    ...[SYNC, TRANSFER].map((s) => ({ label: s, run: () => open(s) })),
    ...(["task", "project", "event", "note"] as const).map((k) => ({
      label: "Thêm " + vi(k),
      run: () => edit(blank(k)),
    })),
    ...items.map((i) => ({
      label: i.title + " · " + vi(i.kind),
      search:
        i.body + " " + i.folder + " " + (project(i) || "") + " " + vi(i.status),
      run: () => edit(i),
    })),
  ].filter((x) =>
    fold(x.label + " " + ("search" in x ? x.search : "")).includes(fold(q)),
  );
  return (
    <div className={"shell " + (light ? "light" : "")}>
      <aside className={menu ? "visible" : ""}>
        <div className="brand">
          <Orbit />
          Personal OS
          <span className="mobile">
            <Icon label="Đóng menu" click={() => toggle(false)}>
              <PanelLeftClose />
            </Icon>
          </span>
        </div>
        <button className="finder" onClick={palette}>
          <Search />
          Tìm kiếm<kbd>Ctrl K</kbd>
        </button>
        <nav>
          {pages.map((s, j) => {
            const I = icons[j];
            return (
              <button
                key={s}
                className={s === page ? "active" : ""}
                onClick={() => go(s)}
              >
                <I />
                {s}
                {!j && <em>{left.length}</em>}
              </button>
            );
          })}
        </nav>
        <div className="grow" />
        <button
          className="settings"
          onClick={() => {
            toggle(false);
            settings();
          }}
        >
          <Settings />
          Cài đặt
        </button>
        <div className="profile">
          <b>{name.trim()[0]?.toUpperCase() || "P"}</b>
          <div>
            {name || "Cá nhân"}
            <small>
              <SyncLabel />
            </small>
          </div>
        </div>
      </aside>
      {menu && (
        <button
          className="shade mobile"
          aria-label="Ẩn menu"
          onClick={() => toggle(false)}
        />
      )}
      <div className="workspace">
        <header>
          <span className="mobile">
            <Icon
              label="Mở menu"
              click={() => {
                show(false);
                toggle(true);
              }}
            >
              <Menu />
            </Icon>
          </span>
          <strong>{page}</strong>
          <button
            className="badge"
            title="Xem tình trạng đồng bộ"
            onClick={() => open(SYNC)}
          >
            <SyncLabel />
          </button>
          <span className="grow" />
          <Icon label="Tìm kiếm và lệnh" click={palette}>
            <Search />
          </Icon>
          {!full && (
            <Icon
              label="Bật hoặc tắt trợ lý"
              click={() => assist(!!task || !panel)}
            >
              <PanelRight className={panel && !task ? "purple" : ""} />
            </Icon>
          )}
        </header>
        {error && !task && <p role="alert">{error}</p>}
        {full ? (
          assistant
        ) : (
          <main key={page}>
            <div className="content">
              {page === "Hôm nay" ? (
                overview
              ) : page === "Dự án" ? (
                <Projects
                  items={items}
                  edit={edit}
                  move={commit}
                  selected={task?.id}
                />
              ) : page === "Ghi chú" ? (
                <Notes {...{ items, edit }} />
              ) : page === SPENDING ? (
                <Spending {...{ money, today, commit }} />
              ) : (
                <Calendar
                  items={items.filter(
                    (i) => i.kind !== "task" || !archived.has(i.project),
                  )}
                  edit={edit}
                  save={save}
                  dues={yearOfDues(money)}
                  openDue={() => go(SPENDING)}
                />
              )}
            </div>
          </main>
        )}
      </div>
      {(task || (panel && !full)) && (
        <>
          <button
            className="shade overlay"
            aria-label={task ? "Ẩn chi tiết" : "Ẩn trợ lý"}
            onClick={() => (task ? closeTask() : show(false))}
          />
          {task ? (
            <TaskPanel
              key={task.id}
              task={task}
              projects={projects}
              error={modal ? "" : error}
              update={updateTask}
              remove={() => {
                warn("");
                begin({ item: task, original: task });
                open(DELETE);
              }}
              close={closeTask}
            />
          ) : (
            assistant
          )}
        </>
      )}
      <Dialog.Root
        open={!!modal}
        onOpenChange={(v) => {
          if (!v) close();
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="backdrop" />
          <Dialog.Content
            aria-describedby={undefined}
            className={"dialog " + (light ? "light" : "")}
          >
            <Dialog.Title>
              {modal === "edit"
                ? (draft.id ? "Sửa " : "Thêm ") + vi(kind)
                : modal}
            </Dialog.Title>
            {(error || (writing && clash)) && (
              <p role="alert">
                {error ||
                  "Mục này vừa được sửa trên máy khác. Nếu bấm Lưu, bản bạn đang viết sẽ thay bản đó."}
              </p>
            )}
            <Dialog.Close className="close" aria-label="Đóng">
              <X />
            </Dialog.Close>
            {modal === SYNC ? (
              <SyncDialog />
            ) : modal === TRANSFER ? (
              <TransferDialog />
            ) : modal === SETTINGS ? (
              <>
                <label>
                  Tên hiển thị
                  <input
                    value={profile.name}
                    maxLength={30}
                    onChange={(e) =>
                      preview({ ...profile, name: e.target.value })
                    }
                  />
                </label>
                <label>
                  Giao diện
                  <select
                    value={light ? "Sáng" : "Tối"}
                    onChange={(e) =>
                      preview({ ...profile, light: e.target.value === "Sáng" })
                    }
                  >
                    <option>Tối</option>
                    <option>Sáng</option>
                  </select>
                </label>
                <p>
                  Ctrl / ⌘ K · Tìm kiếm và lệnh
                  <br />
                  1–6 · Chuyển trang &nbsp; N · Thêm việc &nbsp; A · Trợ lý
                </p>
                <Button onClick={() => commit({ action: "profile", profile })}>
                  Lưu cài đặt
                </Button>
                <div className="wrap">
                  <Button variant="outline" onClick={() => open(SYNC)}>
                    Đồng bộ
                  </Button>
                  <Button variant="outline" onClick={() => open(TRANSFER)}>
                    {TRANSFER}
                  </Button>
                </div>
              </>
            ) : modal === UNSAVED ? (
              <>
                <p>
                  Bạn đang viết dở “
                  {draft.title.trim() || vi(kind) + " chưa có tiêu đề"}”.
                </p>
                <div className="wrap">
                  <Button onClick={saveDraft}>Lưu</Button>
                  <Button variant="outline" onClick={() => open("edit")}>
                    Viết tiếp
                  </Button>
                  <Button
                    variant="ghost"
                    className="red"
                    onClick={() => open("")}
                  >
                    Bỏ thay đổi
                  </Button>
                </div>
              </>
            ) : modal === SEARCH ? (
              <>
                <input
                  aria-label="Tìm lệnh"
                  placeholder="Tìm trang, thao tác hoặc nội dung…"
                  value={q}
                  onChange={(e) => query(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") commands[0]?.run();
                    if (e.key === "ArrowDown") {
                      e.preventDefault();
                      document
                        .querySelector<HTMLButtonElement>(".commands button")
                        ?.focus();
                    }
                  }}
                />
                <div
                  className="commands"
                  onKeyDown={(e) => {
                    const el = e.target as HTMLElement;
                    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                      e.preventDefault();
                      (
                        (e.key === "ArrowDown"
                          ? el.nextElementSibling
                          : el.previousElementSibling) as HTMLElement
                      )?.focus();
                    }
                  }}
                >
                  {commands.map((c, j) => (
                    <button className="row" key={j} onClick={c.run}>
                      {c.label}
                      <CornerDownLeft />
                    </button>
                  ))}
                  {!commands.length && "Không có kết quả"}
                </div>
              </>
            ) : modal === DELETE ? (
              <>
                <p>
                  Xóa “{draft.title}”? Các mục liên kết vẫn được giữ lại. Bạn
                  không thể hoàn tác thao tác này.
                </p>
                <Button
                  onClick={() => commit({ action: "delete", id: draft.id })}
                >
                  Xóa vĩnh viễn
                </Button>
              </>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  saveDraft();
                }}
              >
                {field("title", "Tiêu đề")}
                {kind !== "project" &&
                  field("project", "Dự án", ["", ...projects.map((i) => i.id)])}
                {kind !== "note" &&
                  field(
                    "date",
                    kind === "event" ? "Ngày" : "Hạn hoàn thành",
                    undefined,
                    "date",
                  )}
                {kind === "event" && (
                  <>
                    {field("time", "Bắt đầu", undefined, "time")}
                    {field("end", "Kết thúc", undefined, "time")}
                    {draft.end <= draft.time && (
                      <p>
                        Giờ kết thúc phải sau giờ bắt đầu và trong cùng ngày.
                      </p>
                    )}
                  </>
                )}
                {kind === "note" && field("folder", "Thư mục")}
                {["project", "task"].includes(kind) &&
                  field(
                    "status",
                    "Trạng thái",
                    kind === "task"
                      ? stages
                      : ["Active", "Paused", "Completed", "Archived"],
                  )}
                {kind === "task" && (
                  <>
                    {field("priority", "Mức ưu tiên", [
                      "Low",
                      "Medium",
                      "High",
                    ])}
                    <label>
                      <input
                        type="checkbox"
                        checked={draft.focus}
                        onChange={(e) =>
                          write({ ...draft, focus: e.target.checked })
                        }
                      />{" "}
                      Ưu tiên việc này vào ngày đến hạn
                    </label>
                    {limit && <p>{LIMIT}</p>}
                  </>
                )}
                <label>
                  {kind === "note"
                    ? "Markdown"
                    : kind === "task"
                      ? "Ghi chú công việc"
                      : "Mô tả"}
                  <textarea
                    rows={kind === "note" ? 9 : 3}
                    value={draft.body}
                    onChange={(e) => write({ ...draft, body: e.target.value })}
                  />
                </label>
                <div className="bar">
                  {draft.id && (
                    <Button
                      type="button"
                      variant="ghost"
                      className="red"
                      onClick={() => open(DELETE)}
                    >
                      <Trash2 />
                      Xóa
                    </Button>
                  )}
                  <span className="grow" />
                  <Button disabled={invalid || limit}>Lưu {vi(kind)}</Button>
                </div>
              </form>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
