import { vi, fold } from "./lib/vi";
import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowRight,
  ArrowUp,
  CalendarArrowUp,
  CalendarClock,
  CalendarDays,
  ChartNoAxesColumn,
  Check,
  ChevronRight,
  ChevronsUpDown,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  CircleUserRound,
  CornerDownLeft,
  Layers,
  ListChecks,
  NotebookText,
  Orbit,
  Plus,
  Search,
  Settings,
  Sparkles,
  SquarePen,
  Star,
  Sun,
  Sunrise,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import {
  blank,
  colors,
  day,
  fmt,
  groupsOf,
  type Item,
  lookUp,
  phaseOf,
  type Place,
  stages,
} from "./lib/data";
import { type Picks, ProjectNav, Projects } from "./components/projects";
import { Calendar, Notes } from "./components/views";
import { Scene } from "./components/scene";
import { Sheet } from "./components/sheet";
import { Spending } from "./components/spending";
import { SyncDialog, SyncLabel } from "./components/sync";
import { TaskMenu } from "./components/taskMenu";
import { TaskPanel } from "./components/taskPanel";
import type { Anchor, TaskActions } from "./components/taskRow";
import { Today } from "./components/today";
import { TransferDialog } from "./components/transfer";
import { Button } from "./components/ui/button";
import { changedFields, loadDraft, type Draft, storeDraft } from "./lib/draft";
import { useLayer, usePage } from "./lib/history";
import { HUGE, PHONE, ROOMY, useMedia, WIDE } from "./lib/media";
import { keyDates, reminders } from "./lib/money";
import { closePop, usePopOpen } from "./lib/pops";
import { type Change, undoDelete } from "./lib/workspace";
import { useSync, useSyncTrouble, useWorkspace, workspace } from "./store";
const TODAY = "Hôm nay",
  PROJECTS = "Dự án",
  CALENDAR = "Lịch",
  NOTES = "Ghi chú",
  SPENDING = "Chi tiêu",
  pages = [TODAY, PROJECTS, CALENDAR, NOTES, SPENDING],
  icons = [Sun, Layers, CalendarDays, NotebookText, Wallet],
  ASSISTANT = "Trợ lý AI",
  // Dialogs are known by their titles.
  SETTINGS = "Cài đặt",
  SEARCH = "Tìm kiếm và lệnh",
  DELETE = "Xóa mục",
  DELETE_PROJECTS = "Xóa dự án",
  UNSAVED = "Chưa lưu thay đổi",
  SYNC = "Đồng bộ qua GitHub",
  TRANSFER = "Sao lưu và chuyển dữ liệu",
  LIMIT =
    "Mỗi ngày có tối đa ba việc ưu tiên. Hãy bỏ chọn một việc khác trước.";

/** A short word about what just happened, with a way back where there is one. */
interface Toast {
  text: string;
  Icon: typeof Sun;
  undo?: () => void;
  /** Milliseconds, where the usual time is too short. */
  lasts?: number;
}
function Icon({
  label,
  click,
  className,
  children,
}: {
  label: string;
  click: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      className={className}
      aria-label={label}
      title={label}
      onClick={click}
    >
      {children}
    </button>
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
    connected = useSync((s) => s.repo !== null),
    trouble = useSyncTrouble(),
    phone = useMedia(PHONE),
    roomy = useMedia(ROOMY),
    wide = useMedia(WIDE),
    huge = useMedia(HUGE),
    popped = usePopOpen();
  const [page, nav] = usePage(pages),
    [panel, show] = useState(false),
    // The task whose details take the place of the assistant.
    [taskId, select] = useState(""),
    [menu, popup] = useState<{ id: string; at: Anchor } | null>(null),
    [toast, say] = useState<Toast | null>(null),
    [picks, choose] = useState<Picks | null>(null),
    // The projects that a dialog asks about.
    [doomed, doom] = useState<Item[]>([]),
    // Ctrl+Z still works when the toast is gone.
    undoLast = useRef<(() => void) | null>(null),
    // What the pages show; "" is the usual.
    [place, pickPlace] = useState<Place>({
      project: "",
      group: "",
      done: false,
    }),
    // Where the list of projects has no room of its own, it opens on top of the page.
    [browsing, browse] = useState(false),
    [noteId, pickNote] = useState(""),
    [folder, pickFolder] = useState(""),
    [month, pickMonth] = useState(""),
    // Which view is no longer at its top.
    [down, scroll] = useState(""),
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
    main = useRef<HTMLElement>(null),
    talking = useRef<HTMLDivElement>(null);
  const task = items.find((i) => i.id === taskId && i.kind === "task"),
    menuTask = menu && items.find((i) => i.id === menu.id),
    /** Without enough room the panel covers the page. */
    covered = !wide && (panel || !!task),
    docked = wide && (panel || !!task),
    beside = page === PROJECTS && roomy && (huge || !docked),
    drawer = browsing && page === PROJECTS && !beside && !docked,
    reading = phone && page === NOTES && items.some((i) => i.id === noteId),
    view = page + (reading ? noteId : ""),
    scrolled = down === view;
  // A dialog keeps its content while it slides away.
  const [dialog, keep] = useState(modal);
  if (modal && modal !== dialog) keep(modal);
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
  const phase = phaseOf(now),
    sky = page === TODAY && !scrolled;
  useEffect(() => {
    document.documentElement.classList.toggle("light", light);
    // Around the page, for example behind the clock of a phone.
    const color = getComputedStyle(main.current!).getPropertyValue(
      sky ? "--sky1" : "--bg",
    );
    document
      .querySelector("meta[name=theme-color]")
      ?.setAttribute("content", color);
    // public/theme.js uses it before the app starts.
    localStorage.setItem("personal-os:theme", light ? "light" : "dark");
  }, [light, sky, phase]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(
      () => say(null),
      toast.lasts ?? (toast.undo ? 6000 : 4500),
    );
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    if (chat.length) talking.current?.scrollTo({ top: 99999 });
  }, [chat]);
  const projects = items.filter((i) => i.kind === "project"),
    go = (p: string) => {
      if (p === page) main.current?.scrollTo({ top: 0, behavior: "smooth" });
      nav(p);
      open("");
      select("");
      popup(null);
      pickNote("");
      pickMonth("");
      choose(null);
      browse(false);
      if (!wide) show(false);
    },
    /** What the buttons with the names of the pages do. */
    visit = (p: string) => {
      go(p);
      if (p === PROJECTS && !roomy && projects.length) browse(true);
    },
    pickProject = (id: string) =>
      pickPlace({ project: id, group: "", done: false }),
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
    /** Returns whether it is saved. */
    commit = (change: Change) => {
      const problem = workspace.commit(change);
      if (problem && modal) warn(problem);
      else if (problem) say({ text: problem, Icon: CircleAlert });
      else {
        warn("");
        open("");
      }
      return !problem;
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
        modal === DELETE || modal === UNSAVED
          ? "edit"
          : modal === "edit" && unsaved
            ? UNSAVED
            : "";
      open(next);
      return !next;
    },
    /** Closes what lies on top; returns whether that was all. */
    closeTop = () => {
      const below = () => covered || drawer || reading;
      if (modal) return close() && !menuTask && !below();
      if (closePop()) return !below();
      if (menuTask) {
        popup(null);
        return !below();
      }
      if (covered) {
        assist(false);
        return !drawer && !reading;
      }
      if (drawer) {
        browse(false);
        return true;
      }
      pickNote("");
      return true;
    };
  useLayer(
    !!modal || !!menuTask || popped || covered || drawer || reading,
    closeTop,
  );
  const today = day(0, now),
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
    colorOf = (id: string) =>
      colors[projects.findIndex((p) => p.id === id) % colors.length] ??
      "#8e8e98",
    color = (i: Item) => colorOf(i.project),
    project = (i: Item) => projects.find((p) => p.id === i.project)?.title,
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
    <Sheet
      title={ASSISTANT}
      className="assistant"
      close={() => show(false)}
      action={
        <Icon
          label="Xóa hội thoại"
          className="round glass"
          click={() => talk([])}
        >
          <SquarePen />
        </Icon>
      }
    >
      <div className="conversation" ref={talking}>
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
          Phản hồi theo mẫu, chưa kết nối AI
          <span className="grow" />
          <Button size="icon" aria-label="Gửi" disabled={!prompt.trim()}>
            <ArrowUp />
          </Button>
        </div>
      </form>
    </Sheet>
  );
  const kind = draft.kind;
  const field = (
    k: keyof Item,
    label: string,
    options?: string[],
    input = "text",
  ) => (
    <label className="field">
      {label}
      {options ? (
        <>
          <select
            value={String(draft[k])}
            onChange={(e) => write({ ...draft, [k]: e.target.value })}
          >
            {options.map((v) => (
              <option key={v} value={v}>
                {k === "project"
                  ? (projects.find((p) => p.id === v)?.title ?? "Không có")
                  : vi(v)}
              </option>
            ))}
          </select>
          <ChevronsUpDown />
        </>
      ) : (
        <input
          required={k !== "date" || kind === "event"}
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
    /**
     * Changes a saved task, starting from what is saved and not from what is on screen.
     * Returns whether it is saved.
     */
    update = (
      id: string,
      changes: Partial<Item>,
      done?: Omit<Toast, "undo">,
    ): boolean => {
      const own = workspace.getState().items.find((i) => i.id === id);
      if (!own) return false;
      // The groups of another project are not the same.
      if (
        changes.project !== undefined &&
        !tasks.some(
          (i) => i.project === changes.project && i.group === own.group,
        )
      )
        changes = { group: "", ...changes };
      const item = { ...own, ...changes };
      if (("focus" in changes || "date" in changes) && crowded(item)) {
        say({ text: LIMIT, Icon: CircleAlert });
        // Nothing is lost by that.
        return true;
      }
      const before = Object.fromEntries(
        Object.keys(changes).map((k) => [k, own[k as keyof Item]]),
      );
      const saved = commit({ action: "save", item });
      if (saved && done) say({ ...done, undo: () => update(id, before) });
      return saved;
    },
    /** Deletes at once, and offers the way back. */
    discard = (gone: Item[], text: string) => {
      const ids = gone.map((i) => i.id),
        restore = undoDelete(workspace.getState().items, ids);
      if (!commit({ action: "delete", ids })) return;
      if (ids.includes(taskId)) select("");
      choose(null);
      const undo = () => {
        undoLast.current = null;
        const problem = workspace.commit(restore);
        say(
          problem
            ? { text: problem, Icon: CircleAlert, undo }
            : { text: "Đã khôi phục", Icon: CircleCheck },
        );
      };
      undoLast.current = undo;
      say({ text, Icon: Trash2, undo, lasts: 10000 });
    },
    naming = (gone: Item[], kind: string) =>
      gone.length === 1
        ? `Đã xóa “${gone[0].title}”`
        : `Đã xóa ${gone.length} ${kind}`,
    act: TaskActions = {
      open: edit,
      toggle: (i) =>
        i.status === "Done"
          ? update(
              i.id,
              { status: "Todo" },
              { text: `Chưa xong “${i.title}”`, Icon: CircleDashed },
            )
          : update(
              i.id,
              { status: "Done" },
              { text: `Đã xong “${i.title}”`, Icon: CircleCheck },
            ),
      tomorrow: (i) => {
        const date = day(1, now);
        update(
          i.id,
          // Where tomorrow has no room for another star, it goes without.
          crowded({ ...i, date }) ? { date, focus: false } : { date },
          { text: `Đã dời “${i.title}” sang mai`, Icon: CalendarArrowUp },
        );
      },
      remove: (i) => discard([i], naming([i], "việc")),
      menu: (i, at) => popup({ id: i.id, at }),
    },
    star = (i: Item) =>
      i.focus && i.date === today
        ? update(
            i.id,
            { focus: false },
            { text: `Bỏ ưu tiên “${i.title}”`, Icon: Star },
          )
        : update(
            i.id,
            { focus: true, date: today },
            { text: `Ưu tiên “${i.title}” hôm nay`, Icon: Star },
          ),
    /** What + adds depends on the page. */
    added =
      page === CALENDAR ? "event" : page === NOTES ? "note" : ("task" as const),
    add = () =>
      edit({
        ...blank(added),
        ...(page === NOTES && folder && { folder }),
        ...(page === PROJECTS && {
          project: lookUp(items, place).project?.id ?? "",
          group: place.group,
        }),
      }),
    saveDraft = () => {
      if (invalid || limit) return open("edit");
      const item = {
        ...draft,
        title: draft.title.trim(),
        group: draft.project ? draft.group.trim() : "",
      };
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
  const find = (i: Item) => {
    if (i.kind === "task" || i.kind === "event") return edit(i);
    go(i.kind === "project" ? PROJECTS : NOTES);
    if (i.kind === "project") return pickProject(i.id);
    pickFolder("");
    // Not before the search is closed: on a phone the note has its own step back.
    setTimeout(() => pickNote(i.id));
  };
  const commands = [
    ...pages.map((s) => ({ label: s, run: () => go(s) })),
    { label: ASSISTANT, run: () => (open(""), assist(true)) },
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
      run: () => find(i),
    })),
  ].filter((x) =>
    fold(x.label + " " + ("search" in x ? x.search : "")).includes(fold(q)),
  );
  useEffect(() => {
    function keydown(e: KeyboardEvent) {
      // Something on the page has already dealt with it.
      if (e.defaultPrevented) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (!unsaved) palette();
        else if (modal === "edit") close();
        return;
      }
      if (
        (e.ctrlKey || e.metaKey) &&
        !e.shiftKey &&
        e.key.toLowerCase() === "z" &&
        undoLast.current &&
        !modal &&
        !(e.target as HTMLElement).isContentEditable &&
        !/INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)
      ) {
        e.preventDefault();
        undoLast.current();
        return;
      }
      if (e.key === "Escape") {
        if (modal || closePop()) return;
        if (menuTask) popup(null);
        else if (picks) choose(null);
        else if (drawer) browse(false);
        else assist(false);
        return;
      }
      if (
        modal ||
        menuTask ||
        popped ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        (e.target as HTMLElement).isContentEditable ||
        /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)
      )
        return;
      if (e.key === "n") {
        e.preventDefault();
        add();
      }
      if (e.key === "a") assist(!!task || !panel);
      if (/^[1-5]$/.test(e.key)) go(pages[+e.key - 1]);
    }
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  });
  const addLabel = "Thêm " + vi(added),
    navigation = (
      <ProjectNav
        pick={(to) => {
          pickPlace(to);
          choose(null);
          browse(false);
          main.current?.scrollTo({ top: 0 });
        }}
        color={colorOf}
        search={palette}
        remove={(some) => {
          warn("");
          doom(some);
          open(DELETE_PROJECTS);
        }}
        {...{ items, place, edit, picks, choose }}
      />
    ),
    leaving = dialog === DELETE ? [draft] : doomed,
    inside = tasks.filter((i) => leaving.some((p) => p.id === i.project)),
    groupNames = [
      ...groupsOf(tasks.filter((i) => i.project === draft.project)).keys(),
    ];
  return (
    <div className="shell">
      <div
        className={
          "workspace " +
          (covered || drawer ? "pushed " : "") +
          (docked ? "docked " : "") +
          (task ? "withTask " : "") +
          (page === PROJECTS ? "onProjects " : "") +
          (beside ? "withNav" : "")
        }
      >
        <main
          key={page}
          ref={main}
          className={phase}
          onScroll={(e) => scroll(e.currentTarget.scrollTop > 56 ? view : "")}
        >
          {page === TODAY && <Scene />}
          <div className="content">
            {page === TODAY ? (
              <Today
                tasks={due}
                reminders={reminders(money, today)}
                plan={() => ask(prompts[0])}
                start={
                  items.length
                    ? null
                    : {
                        transfer: () => open(TRANSFER),
                        connect: connected ? null : () => open(SYNC),
                      }
                }
                selected={task?.id}
                add={(k) => edit(blank(k))}
                openEvent={edit}
                openMoney={(m) => {
                  go(SPENDING);
                  pickMonth(m);
                }}
                {...{ now, today, name, late, events, project, color, act }}
              />
            ) : page === PROJECTS ? (
              <Projects
                pick={pickPlace}
                move={commit}
                selected={task?.id}
                browse={beside || docked ? undefined : () => browse(true)}
                openSync={() => open(SYNC)}
                choose={(next) => {
                  // The details would be in the way.
                  if (next && !picks) select("");
                  choose(next);
                }}
                remove={(some) => discard(some, naming(some, "việc"))}
                {...{ items, today, place, edit, add, act, picks }}
              />
            ) : page === NOTES ? (
              <Notes
                key={String(phone)}
                id={noteId}
                pick={pickNote}
                alone={phone}
                {...{ items, folder, pickFolder, edit }}
              />
            ) : page === SPENDING ? (
              <Spending pick={pickMonth} {...{ money, today, commit, month }} />
            ) : (
              <Calendar
                items={items.filter(
                  (i) => i.kind !== "task" || !archived.has(i.project),
                )}
                color={colorOf}
                dates={keyDates(money, today)}
                openDate={() => go(SPENDING)}
                {...{ today, edit, save }}
              />
            )}
          </div>
        </main>
        <header className={"top " + (scrolled ? "scrolled" : "")}>
          {trouble && (
            <button className="glass pill" onClick={() => open(SYNC)}>
              <SyncLabel />
            </button>
          )}
          <strong aria-hidden="true">{page}</strong>
          <div className="glass tools">
            <Icon label={SEARCH} click={palette}>
              <Search />
            </Icon>
            <Icon label={addLabel} className="roomy" click={add}>
              <Plus />
            </Icon>
            <Icon
              label={ASSISTANT}
              className="handy"
              click={() => assist(true)}
            >
              <Sparkles />
            </Icon>
            <Icon label={SETTINGS} className="handy" click={settings}>
              <CircleUserRound />
            </Icon>
          </div>
        </header>
        {beside && (
          <nav className="projectNav" aria-label="Dự án và nhóm việc">
            <h3>Dự án</h3>
            {navigation}
          </nav>
        )}
        <aside className="glass">
          <div className="brand">
            <Orbit />
            Personal OS
          </div>
          <nav>
            {pages.map((s, j) => {
              const I = icons[j];
              return (
                <button
                  key={s}
                  aria-current={s === page ? "page" : undefined}
                  onClick={() => visit(s)}
                >
                  <I />
                  {s}
                  {!j && left.length > 0 && <em>{left.length}</em>}
                </button>
              );
            })}
          </nav>
          <span className="grow" />
          <nav className="quiet">
            <button
              className={panel && !task ? "on" : ""}
              onClick={() => assist(!!task || !panel)}
            >
              <Sparkles />
              {ASSISTANT}
            </button>
            <button onClick={settings}>
              <Settings />
              {SETTINGS}
            </button>
            <button
              className={trouble ? "state trouble" : "state"}
              onClick={() => open(SYNC)}
            >
              <i />
              <SyncLabel />
            </button>
          </nav>
        </aside>
        <div className="dock">
          <nav className="glass">
            {pages.map((s, j) => {
              const I = icons[j];
              return (
                <button
                  key={s}
                  aria-current={s === page ? "page" : undefined}
                  onClick={() => visit(s)}
                >
                  <I />
                  {s}
                </button>
              );
            })}
          </nav>
          <button className="plus" aria-label={addLabel} onClick={add}>
            <Plus />
          </button>
        </div>
      </div>
      {drawer && !covered && (
        <Sheet title="Dự án" className="projectNav" close={() => browse(false)}>
          <div className="inside">{navigation}</div>
        </Sheet>
      )}
      {task ? (
        <TaskPanel
          key={task.id}
          task={task}
          projects={projects}
          groups={groupsOf(
            tasks.filter((i) => task.project && i.project === task.project),
          )}
          color={colorOf}
          update={(changes) => update(task.id, changes)}
          tomorrow={() => act.tomorrow(task)}
          createProject={(title) => {
            const id = crypto.randomUUID();
            if (
              commit({
                action: "save",
                item: { ...blank("project"), id, title, date: "" },
              })
            )
              update(task.id, { project: id });
          }}
          openProject={() => {
            const { project } = task;
            go(PROJECTS);
            pickProject(project);
          }}
          toggle={() => {
            act.toggle(task);
            if (!wide && task.status !== "Done") assist(false);
          }}
          remove={() => act.remove(task)}
          close={() => assist(false)}
        />
      ) : (
        panel && assistant
      )}
      {menu && menuTask && (
        <TaskMenu
          task={menuTask}
          at={menu.at}
          stage={(i, status) =>
            update(
              i.id,
              { status },
              {
                text: `“${i.title}”: ${vi(status).toLowerCase()}`,
                Icon: CircleDashed,
              },
            )
          }
          close={() => popup(null)}
          {...{ today, act, star }}
        />
      )}
      {toast && (
        <div className="toast glass" role="status">
          <toast.Icon />
          <span>{toast.text}</span>
          {toast.undo && (
            <button
              onClick={() => {
                say(null);
                toast.undo!();
              }}
            >
              Hoàn tác
            </button>
          )}
        </div>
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
            className={
              "dialog " +
              (dialog === SEARCH ? "finder" : dialog === "edit" ? "form" : "")
            }
          >
            <Dialog.Title>
              {dialog === "edit"
                ? (draft.id ? "Sửa " : "Thêm ") + vi(kind)
                : dialog}
            </Dialog.Title>
            {(error || (writing && clash)) && (
              <p role="alert">
                {error ||
                  "Mục này vừa được sửa trên máy khác. Nếu bấm Lưu, bản bạn đang viết sẽ thay bản đó."}
              </p>
            )}
            <Dialog.Close className="round close" aria-label="Đóng">
              <X />
            </Dialog.Close>
            {dialog === "edit" && (
              <button
                form="item"
                className="round confirm handy"
                aria-label={"Lưu " + vi(kind)}
                disabled={invalid || limit}
              >
                <Check />
              </button>
            )}
            {dialog === SYNC ? (
              <SyncDialog />
            ) : dialog === TRANSFER ? (
              <TransferDialog />
            ) : dialog === SETTINGS ? (
              <>
                <div className="group">
                  <label className="field">
                    Tên hiển thị
                    <input
                      value={profile.name}
                      maxLength={30}
                      placeholder="Chưa có"
                      onChange={(e) =>
                        preview({ ...profile, name: e.target.value })
                      }
                    />
                  </label>
                  <label className="field">
                    Giao diện
                    <select
                      value={light ? "Sáng" : "Tối"}
                      onChange={(e) =>
                        preview({
                          ...profile,
                          light: e.target.value === "Sáng",
                        })
                      }
                    >
                      <option>Tối</option>
                      <option>Sáng</option>
                    </select>
                    <ChevronsUpDown />
                  </label>
                </div>
                <div className="group">
                  <button className="item" onClick={() => open(SYNC)}>
                    <span className="text">Đồng bộ</span>
                    <span className="muted">
                      <SyncLabel />
                    </span>
                    <ChevronRight />
                  </button>
                  <button className="item" onClick={() => open(TRANSFER)}>
                    <span className="text">{TRANSFER}</span>
                    <ChevronRight />
                  </button>
                </div>
                <p className="roomy">
                  Ctrl / ⌘ K · Tìm kiếm và lệnh
                  <br />
                  1–5 · Chuyển trang &nbsp; N · Thêm mục &nbsp; A · Trợ lý
                </p>
                <Button onClick={() => commit({ action: "profile", profile })}>
                  Lưu cài đặt
                </Button>
              </>
            ) : dialog === UNSAVED ? (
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
            ) : dialog === SEARCH ? (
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
                    <button key={j} onClick={c.run}>
                      {c.label}
                      <CornerDownLeft />
                    </button>
                  ))}
                  {!commands.length && "Không có kết quả"}
                </div>
              </>
            ) : dialog === DELETE || dialog === DELETE_PROJECTS ? (
              <>
                <p>
                  Xóa{" "}
                  {leaving.length === 1
                    ? `“${leaving[0].title}”`
                    : leaving.length + " dự án"}
                  ?{" "}
                  {inside.length > 0 &&
                    `Bên trong có ${inside.length} việc. Sự kiện và ghi chú liên kết vẫn được giữ lại. `}
                  Xóa nhầm thì bấm Hoàn tác ngay sau đó.
                </p>
                <div className="wrap">
                  {inside.length > 0 && (
                    <Button
                      onClick={() =>
                        discard(
                          [...leaving, ...inside],
                          `${naming(leaving, "dự án")} và ${inside.length} việc`,
                        )
                      }
                    >
                      Xóa dự án và {inside.length} việc
                    </Button>
                  )}
                  <Button
                    variant={inside.length ? "outline" : undefined}
                    onClick={() => discard(leaving, naming(leaving, "dự án"))}
                  >
                    {inside.length ? "Chỉ xóa dự án, giữ việc" : "Xóa"}
                  </Button>
                </div>
              </>
            ) : (
              <form
                id="item"
                onSubmit={(e) => {
                  e.preventDefault();
                  saveDraft();
                }}
              >
                <input
                  required
                  autoFocus={!draft.id}
                  aria-label="Tiêu đề"
                  placeholder="Tiêu đề"
                  value={draft.title}
                  onChange={(e) => write({ ...draft, title: e.target.value })}
                />
                <div className="group">
                  {kind === "note" && field("folder", "Thư mục")}
                  {kind !== "note" &&
                    field(
                      "date",
                      kind === "event" ? "Ngày" : "Hạn",
                      undefined,
                      "date",
                    )}
                  {kind === "event" && (
                    <>
                      {field("time", "Bắt đầu", undefined, "time")}
                      {field("end", "Kết thúc", undefined, "time")}
                    </>
                  )}
                  {kind !== "project" &&
                    field("project", "Dự án", [
                      "",
                      ...projects.map((i) => i.id),
                    ])}
                  {kind === "task" && draft.project && (
                    <label className="field">
                      Nhóm việc
                      <input
                        type="text"
                        list="groups"
                        maxLength={60}
                        placeholder="Không có"
                        value={draft.group}
                        onChange={(e) =>
                          write({ ...draft, group: e.target.value })
                        }
                      />
                      <datalist id="groups">
                        {groupNames.map((g) => (
                          <option key={g} value={g} />
                        ))}
                      </datalist>
                    </label>
                  )}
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
                      <label className="field">
                        Ưu tiên trong ngày
                        <input
                          type="checkbox"
                          checked={draft.focus}
                          onChange={(e) =>
                            write({ ...draft, focus: e.target.checked })
                          }
                        />
                      </label>
                    </>
                  )}
                </div>
                {limit && <p className="red">{LIMIT}</p>}
                {kind === "event" && draft.end <= draft.time && (
                  <p className="red">
                    Giờ kết thúc phải sau giờ bắt đầu và trong cùng ngày.
                  </p>
                )}
                <textarea
                  aria-label={kind === "note" ? "Nội dung" : "Mô tả"}
                  placeholder={
                    kind === "note"
                      ? "Nội dung, có thể viết bằng Markdown"
                      : kind === "task"
                        ? "Ghi chú công việc"
                        : "Mô tả"
                  }
                  rows={kind === "note" ? 11 : 3}
                  value={draft.body}
                  onChange={(e) => write({ ...draft, body: e.target.value })}
                />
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
                  <Button className="roomy" disabled={invalid || limit}>
                    Lưu {vi(kind)}
                  </Button>
                </div>
              </form>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
