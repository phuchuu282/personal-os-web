import { useState } from "react";
import { createPortal } from "react-dom";
import {
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleCheck,
  CircleDashed,
  CircleDot,
  Check,
  Inbox,
  Layers,
  ListChecks,
  Plus,
  Search,
  SlidersHorizontal,
  SquarePen,
  Star,
  SquareCheck,
  Tags,
  Trash2,
  X,
} from "lucide-react";
import { progress } from "../lib/blocks";
import type { Move } from "../lib/board";
import {
  blank,
  daysUntil,
  fmt,
  groupsOf,
  type Item,
  lookUp,
  LOOSE,
  near,
  type Place,
} from "../lib/data";
import { vi } from "../lib/vi";
import { useSync, useSyncTrouble } from "../store";
import { Board } from "./board";
import { Pop } from "./pop";
import { SyncLabel } from "./sync";
import { Group, Mark, Priority } from "./tags";
import { Swipe, type TaskActions } from "./taskRow";
import { Button } from "./ui/button";

const open = (i: Item) => i.status !== "Done";

/** Choosing several of one kind, to delete them together. */
export interface Picks {
  kind: "task" | "project";
  ids: string[];
}
const flip = (ids: string[], id: string) =>
  ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
const Box = ({ on }: { on: boolean }) => (
  <span className={"pickBox " + (on ? "on" : "")} aria-hidden="true">
    <Check />
  </span>
);

/** All projects, and the groups of the one on screen. */
export function ProjectNav({
  items,
  place,
  pick,
  color,
  edit,
  search,
  picks,
  choose,
  remove,
}: {
  items: Item[];
  place: Place;
  pick: (place: Place) => void;
  color: (project: string) => string;
  edit: (i: Item) => void;
  search: () => void;
  picks: Picks | null;
  choose: (picks: Picks | null) => void;
  remove: (projects: Item[]) => void;
}) {
  const { project, loose, own } = lookUp(items, place),
    all = items.filter((i) => i.kind === "project"),
    [old, look] = useState(project?.status === "Archived"),
    [closed, fold] = useState<string[]>([]),
    projects = all.filter((i) => (i.status === "Archived") === old),
    picking = picks?.kind === "project",
    // Only what can be seen here.
    picked = projects.filter((p) => picking && picks.ids.includes(p.id)),
    groups = groupsOf(own),
    here = project?.id ?? LOOSE,
    count = (some: Item[]) => some.filter(open).length,
    to = (more: Partial<Place>) => () =>
      pick({ project: here, group: "", done: false, ...more });
  const section = (
    Icon: typeof Star,
    name: string,
    children: React.ReactNode,
  ) => {
    const shut = closed.includes(name);
    return (
      <>
        <button
          className="heading"
          aria-expanded={!shut}
          onClick={() =>
            fold(shut ? closed.filter((x) => x !== name) : [...closed, name])
          }
        >
          <Icon />
          {name}
          <ChevronUp className={shut ? "shut" : ""} />
        </button>
        {!shut && <div className="branch">{children}</div>}
      </>
    );
  };
  return (
    <>
      <div className="segments">
        {["Đang chạy", "Lưu trữ"].map((x, j) => (
          <button
            key={x}
            className={old === !!j ? "on" : ""}
            aria-pressed={old === !!j}
            onClick={() => look(!!j)}
          >
            {x}
          </button>
        ))}
      </div>
      <button className="find" onClick={search}>
        <Search />
        Tìm dự án, việc…
        <kbd>Ctrl K</kbd>
      </button>
      {section(
        Layers,
        "Dự án",
        <>
          {projects.map((p) => (
            <button
              key={p.id}
              role={picking ? "checkbox" : undefined}
              aria-checked={picking ? picked.includes(p) : undefined}
              aria-current={p === project && !picking ? "true" : undefined}
              onClick={
                picking
                  ? () => choose({ ...picks, ids: flip(picks.ids, p.id) })
                  : to({ project: p.id })
              }
            >
              {picking && <Box on={picked.includes(p)} />}
              <Mark title={p.title} color={color(p.id)} />
              <span>{p.title}</span>
              <Count
                n={count(
                  items.filter((i) => i.kind === "task" && i.project === p.id),
                )}
              />
            </button>
          ))}
          {loose.length > 0 && !old && !picking && (
            <button
              aria-current={!project ? "true" : undefined}
              onClick={to({ project: LOOSE })}
            >
              <Inbox />
              <span>Chưa thuộc dự án</span>
              <Count n={count(loose)} />
            </button>
          )}
          {!projects.length && (
            <small>
              {old ? "Chưa lưu trữ dự án nào." : "Chưa có dự án nào."}
            </small>
          )}
        </>,
      )}
      {project && !picking && (
        <>
          <button
            className="entry"
            aria-current={!place.group && !place.done ? "true" : undefined}
            onClick={to({})}
          >
            <ListChecks />
            <span>Tất cả việc</span>
            <Count n={count(own)} />
          </button>
          {groups.size > 0 &&
            section(
              Tags,
              "Nhóm việc",
              [...groups].map(([name, shade]) => (
                <button
                  key={name}
                  aria-current={place.group === name ? "true" : undefined}
                  onClick={to({ group: name })}
                >
                  <span># {name}</span>
                  <Count
                    n={count(own.filter((i) => i.group === name))}
                    shade={shade}
                  />
                </button>
              )),
            )}
          <button
            className="entry"
            aria-current={place.done ? "true" : undefined}
            onClick={to({ done: true })}
          >
            <CircleCheck />
            <span>Đã hoàn thành</span>
            <Count n={own.length - count(own)} />
          </button>
        </>
      )}
      {picking ? (
        <div className="foot">
          <button
            onClick={() =>
              choose({
                ...picks,
                ids:
                  picked.length === projects.length
                    ? []
                    : projects.map((p) => p.id),
              })
            }
          >
            <ListChecks />
            {picked.length === projects.length && picked.length
              ? "Bỏ chọn tất cả"
              : "Chọn tất cả"}
          </button>
          <button
            className="red"
            disabled={!picked.length}
            onClick={() => remove(picked)}
          >
            <Trash2 />
            Xóa {picked.length || ""} dự án
          </button>
          <button onClick={() => choose(null)}>
            <X />
            Thôi chọn
          </button>
        </div>
      ) : (
        <div className="foot">
          {projects.length > 0 && (
            <button onClick={() => choose({ kind: "project", ids: [] })}>
              <SquareCheck />
              Chọn nhiều dự án
            </button>
          )}
          <button className="new" onClick={() => edit(blank("project"))}>
            <Plus />
            Dự án mới
          </button>
        </div>
      )}
    </>
  );
}
const Count = ({ n, shade }: { n: number; shade?: string }) =>
  n ? (
    <em className={shade ? "counted" : ""} style={{ background: shade }}>
      {n}
    </em>
  ) : null;

const Bar = ({ part, color }: { part: number; color?: string }) => (
  <span className="gauge" aria-hidden="true">
    <i
      style={{
        width: Math.round(part * 100) + "%",
        background:
          color ??
          (part < 0.3 ? "#ff8178" : part < 0.5 ? "#f0b93a" : "#3fbf68"),
      }}
    />
  </span>
);

const stageIcons: Record<string, typeof Star> = {
  Todo: CircleDashed,
  "In Progress": CircleDot,
  Done: CircleCheck,
};
function Row({
  task,
  today,
  shade,
  selected,
  act,
  picked,
  flip,
}: {
  task: Item;
  today: string;
  shade?: string;
  selected: boolean;
  act: TaskActions;
  /** undefined = not choosing */
  picked?: boolean;
  flip: () => void;
}) {
  const done = !open(task),
    part = progress(task),
    Icon = stageIcons[task.status],
    left = task.date && !done ? daysUntil(task.date, today) : null;
  const name = (
      <>
        <b className={done ? "strike" : ""}>
          {task.title}
          {task.focus && <Star className="star" aria-label="Ưu tiên" />}
        </b>
        {task.group && <small>{task.group}</small>}
      </>
    ),
    cells = (
      <>
        <span className={"stageNow " + task.status.replace(" ", "")}>
          <Icon />
          {vi(task.status)}
        </span>
        <span className={"part " + (part ? "" : "zero")}>
          <Bar part={part} />
          <span>{Math.round(part * 100)}%</span>
        </span>
        <span className="level">
          <Priority level={task.priority} />
        </span>
        <span className="when">{task.date ? fmt(task.date) : "—"}</span>
        <span
          className={
            "left " +
            (left === null ? "" : left < 0 ? "red" : left < 2 ? "gold" : "")
          }
        >
          {left === null
            ? "—"
            : left < 0
              ? "Quá " + -left + " ngày"
              : left < 2
                ? near(task.date, today)
                : left + " ngày"}
        </span>
      </>
    );
  if (picked !== undefined)
    return (
      <div className="swipe">
        <div className={"task row " + (picked ? "selected" : "")}>
          <Box on={picked} />
          <button
            className="what"
            role="checkbox"
            aria-checked={picked}
            onClick={flip}
          >
            {name}
          </button>
          {cells}
        </div>
      </div>
    );
  return (
    <Swipe className="row" {...{ task, selected, act }}>
      {(press) => (
        <>
          <button
            className="tile"
            style={{ background: shade }}
            aria-label={
              (done ? "Đánh dấu chưa xong: " : "Đánh dấu xong: ") + task.title
            }
            title={done ? "Đánh dấu chưa xong" : "Đánh dấu xong"}
            onClick={press(act.toggle)}
          >
            <span>{task.title.charAt(0).toUpperCase()}</span>
            <Check />
          </button>
          <button className="what" onClick={press(act.open)}>
            {name}
          </button>
          {cells}
        </>
      )}
    </Swipe>
  );
}

/** This many tasks fit on a usual screen. */
const PAGE = 10;
function Table({
  tasks,
  today,
  groups,
  selected,
  act,
  picks,
  choose,
}: {
  tasks: Item[];
  today: string;
  groups: Map<string, string>;
  selected?: string;
  act: TaskActions;
  picks?: string[];
  choose: (ids: string[]) => void;
}) {
  const [at, turn] = useState(0),
    pages = Math.ceil(tasks.length / PAGE),
    // The last page may be gone by now.
    page = Math.min(at, pages - 1),
    shown = tasks.slice(page * PAGE, (page + 1) * PAGE);
  return (
    <div className="taskTable">
      <div className="row titles" aria-hidden="true">
        <span>Công việc</span>
        <span>Trạng thái</span>
        <span>Tiến độ</span>
        <span>Ưu tiên</span>
        <span>Hạn</span>
        <span>Còn lại</span>
      </div>
      {shown.map((i) => (
        <Row
          key={i.id}
          task={i}
          shade={groups.get(i.group)}
          selected={i.id === selected}
          picked={picks?.includes(i.id)}
          flip={() => choose(flip(picks ?? [], i.id))}
          {...{ today, act }}
        />
      ))}
      <footer>
        {pages > 1
          ? `Hiện ${shown.length} trong ${tasks.length} việc`
          : tasks.length + " việc"}
        {pages > 1 && (
          <span>
            <button
              aria-label="Trang trước"
              disabled={!page}
              onClick={() => turn(page - 1)}
            >
              <ChevronLeft />
            </button>
            {page + 1} / {pages}
            <button
              aria-label="Trang sau"
              disabled={page === pages - 1}
              onClick={() => turn(page + 1)}
            >
              <ChevronRight />
            </button>
          </span>
        )}
      </footer>
    </div>
  );
}

const dues: [name: string, fits: (i: Item, today: string) => boolean][] = [
    ["Quá hạn", (i, today) => !!i.date && open(i) && i.date < today],
    ["Hôm nay", (i, today) => i.date === today],
    [
      "7 ngày tới",
      (i, today) =>
        !!i.date && i.date >= today && daysUntil(i.date, today) <= 7,
    ],
    ["Chưa có hạn", (i) => !i.date],
  ],
  levels = ["High", "Medium", "Low"] as const,
  byDate = (a: Item, b: Item) => (a.date || "9").localeCompare(b.date || "9"),
  sorts: [name: string, compare: (a: Item, b: Item) => number][] = [
    ["Hạn gần nhất", byDate],
    [
      "Ưu tiên cao trước",
      (a, b) =>
        levels.indexOf(a.priority) - levels.indexOf(b.priority) || byDate(a, b),
    ],
    ["Tên", (a, b) => a.title.localeCompare(b.title, "vi")],
  ],
  anything = { level: "", due: "", sort: sorts[0][0] };

const VIEW = "personal-os:projects";
function savedView() {
  try {
    return localStorage.getItem(VIEW) !== "board";
  } catch {
    return true;
  }
}

export function Projects({
  items,
  today,
  place,
  pick,
  edit,
  add,
  act,
  move,
  selected,
  browse,
  openSync,
  picks,
  choose,
  remove,
}: {
  items: Item[];
  today: string;
  place: Place;
  pick: (place: Place) => void;
  edit: (i: Item) => void;
  add: () => void;
  act: TaskActions;
  move: (m: Move) => void;
  selected?: string;
  /** Opens the list of projects, where it is not beside the page. */
  browse?: () => void;
  openSync: () => void;
  picks: Picks | null;
  choose: (picks: Picks | null) => void;
  remove: (tasks: Item[]) => void;
}) {
  const { project, own } = lookUp(items, place),
    synced = useSync((s) => s.lastSyncedAt),
    trouble = useSyncTrouble(),
    [preferred, view] = useState(savedView),
    picking = picks?.kind === "task",
    // There is no board of what is done. Choosing needs the list.
    // Tasks without a project get a board of their own.
    list = picking || preferred || place.done,
    [withDone, include] = useState(false),
    [filter, narrow] = useState(anything),
    [filters, open1] = useState<HTMLElement | null>(null),
    groups = groupsOf(own),
    // A group is gone as soon as its last task leaves it.
    group = groups.has(place.group) ? place.group : "",
    due = dues.find(([name]) => name === filter.due)?.[1],
    narrowed = !!filter.level || !!filter.due,
    some = own.filter(
      (i) =>
        (!group || i.group === group) &&
        (!filter.level || i.priority === filter.level) &&
        (!due || due(i, today)),
    ),
    listed = some
      .filter((i) => (place.done ? !open(i) : withDone || open(i)))
      .sort(sorts.find(([name]) => name === filter.sort)![1]),
    // What a filter hides must not be deleted with the rest.
    picked = listed.filter((i) => picking && picks.ids.includes(i.id)),
    done = own.filter((i) => !open(i)).length,
    name = project?.title ?? "Chưa thuộc dự án",
    about =
      project &&
      [
        project.body.trim(),
        project.date && ("Hạn " + fmt(project.date)).replaceAll(" ", "\u00a0"),
      ].filter(Boolean),
    all = () => pick({ project: project?.id ?? LOOSE, group: "", done: false }),
    part = group ? "# " + group : place.done ? "Đã hoàn thành" : "";
  if (!project && !own.length)
    return (
      <>
        <h1>Dự án</h1>
        <div className="group pad start">
          <b>Chưa có dự án nào</b>
          <p>
            Dự án gom các việc cùng một mục tiêu, có bảng và danh sách riêng.
          </p>
          <div className="wrap">
            <Button onClick={() => edit(blank("project"))}>
              <Plus />
              Dự án mới
            </Button>
            {browse && items.some((i) => i.kind === "project") && (
              <Button variant="outline" onClick={browse}>
                Xem dự án đã lưu trữ
              </Button>
            )}
          </div>
        </div>
      </>
    );
  const chips = (
    title: string,
    values: readonly string[],
    value: string,
    choose: (v: string) => void,
    show = (v: string) => v,
  ) => (
    <div className="chooseOne" role="radiogroup" aria-label={title}>
      <small>{title}</small>
      {values.map((v) => (
        <button
          key={v}
          role="radio"
          aria-checked={v === value}
          className={"chip " + (v === value ? "active" : "")}
          onClick={() => choose(v)}
        >
          {show(v)}
        </button>
      ))}
    </div>
  );
  const doneToo = (
    <label className="doneToo">
      Hiện việc đã xong
      <input
        type="checkbox"
        checked={withDone}
        onChange={(e) => include(e.target.checked)}
      />
    </label>
  );
  return (
    <div className={"projectPage " + (picking ? "picking" : "")}>
      <div className="crumbs">
        {browse ? <button onClick={browse}>Dự án</button> : "Dự án"}
        <ChevronRight />
        {part ? <button onClick={all}>{name}</button> : <b>{name}</b>}
        {part && (
          <>
            <ChevronRight />
            <b>{part}</b>
          </>
        )}
        <button
          className={"synced " + (trouble ? "trouble" : "")}
          onClick={openSync}
        >
          <i />
          <SyncLabel />
          {synced &&
            " " +
              new Date(synced).toLocaleTimeString("vi-VN", {
                hour: "2-digit",
                minute: "2-digit",
              })}
        </button>
      </div>
      <h1>
        {name}
        {project && (
          <button
            className="tool"
            aria-label={"Sửa dự án " + name}
            title="Sửa dự án"
            onClick={() => edit(project)}
          >
            <SquarePen />
          </button>
        )}
      </h1>
      {!!about?.length && <p className="about">{about.join(" · ")}</p>}
      <div className="controls">
        <span className="tally">
          <Bar part={done / (own.length || 1)} color="#6a63ee" />
          {done}/{own.length} việc
        </span>
        {list && !place.done && doneToo}
        <span className="grow" />
        {!place.done && (
          <div className="segments">
            {["Kanban", "Bảng"].map((x, j) => (
              <button
                key={x}
                className={list === !!j ? "on" : ""}
                aria-pressed={list === !!j}
                onClick={() => {
                  if (picking) choose(null);
                  view(!!j);
                  try {
                    localStorage.setItem(VIEW, j ? "list" : "board");
                  } catch {
                    // Then it is the list again next time.
                  }
                }}
              >
                {x}
              </button>
            ))}
          </div>
        )}
        {browse && (
          <button className="control" onClick={browse}>
            <Tags />
            Nhóm
          </button>
        )}
        <button
          className={"control " + (narrowed ? "on" : "")}
          aria-label="Lọc và sắp xếp"
          aria-haspopup="dialog"
          onClick={(e) => open1(e.currentTarget)}
        >
          <SlidersHorizontal />
          <span>Lọc</span>
        </button>
        {(picking || own.length > 0) && (
          <button
            className={"control " + (picking ? "on" : "")}
            aria-label="Chọn nhiều việc"
            aria-pressed={picking}
            title="Chọn nhiều việc"
            onClick={() => choose(picking ? null : { kind: "task", ids: [] })}
          >
            <SquareCheck />
            <span>Chọn</span>
          </button>
        )}
        <button className="control main" onClick={add}>
          <Plus />
          Việc mới
        </button>
      </div>
      {filters && (
        <Pop title="Lọc và sắp xếp" at={filters} close={() => open1(null)}>
          {chips(
            "Mức ưu tiên",
            ["", ...levels],
            filter.level,
            (level) => narrow({ ...filter, level }),
            (v) => (v ? vi(v) : "Tất cả"),
          )}
          {chips(
            "Hạn",
            ["", ...dues.map(([name]) => name)],
            filter.due,
            (due) => narrow({ ...filter, due }),
            (v) => v || "Tất cả",
          )}
          {list &&
            chips(
              "Sắp xếp",
              sorts.map(([name]) => name),
              filter.sort,
              (sort) => narrow({ ...filter, sort }),
            )}
          {list && !place.done && doneToo}
        </Pop>
      )}
      {(part || narrowed) && (
        <div className="narrowed">
          {group ? (
            <button onClick={all} aria-label={"Bỏ lọc nhóm " + group}>
              <Group name={group} shade={groups.get(group)} />
              <X />
            </button>
          ) : (
            part && (
              <button onClick={all} aria-label={"Bỏ lọc " + part}>
                <span className="tag">{part}</span>
                <X />
              </button>
            )
          )}
          {narrowed && (
            <button
              aria-label="Bỏ lọc"
              onClick={() => narrow({ ...anything, sort: filter.sort })}
            >
              <span className="tag">
                {[
                  filter.level && "Ưu tiên " + vi(filter.level).toLowerCase(),
                  filter.due,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              <X />
            </button>
          )}
        </div>
      )}
      {!list ? (
        <Board
          key={project?.id ?? LOOSE}
          tasks={some}
          {...{ today, act, move, selected }}
        />
      ) : listed.length ? (
        <Table
          key={[
            project?.id,
            group,
            place.done,
            ...Object.values(filter),
          ].join()}
          tasks={listed}
          picks={picking ? picks.ids : undefined}
          choose={(ids) => choose({ kind: "task", ids })}
          {...{ today, groups, selected, act }}
        />
      ) : (
        <p className="group none">
          {!own.length
            ? "Dự án này chưa có việc."
            : narrowed || group
              ? "Không có việc nào phù hợp."
              : place.done
                ? "Chưa có việc nào xong."
                : "Mọi việc ở đây đã xong."}
        </p>
      )}
      {picking &&
        // Not inside the page, which may move or hold on to it.
        createPortal(
          <div
            className="pickBar glass"
            role="toolbar"
            aria-label="Việc đã chọn"
          >
            <span role="status">Đã chọn {picked.length}</span>
            <button
              disabled={!listed.length}
              onClick={() =>
                choose({
                  kind: "task",
                  ids:
                    picked.length === listed.length
                      ? []
                      : listed.map((i) => i.id),
                })
              }
            >
              {picked.length && picked.length === listed.length
                ? "Bỏ chọn"
                : `Chọn cả ${listed.length}`}
            </button>
            <button
              className="red"
              disabled={!picked.length}
              onClick={() => remove(picked)}
            >
              <Trash2 />
              Xóa
            </button>
            <button aria-label="Thôi chọn" onClick={() => choose(null)}>
              <X />
            </button>
          </div>,
          document.body,
        )}
    </div>
  );
}
