import { useState } from "react";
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
  Tags,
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

/** All projects, and the groups of the one on screen. */
export function ProjectNav({
  items,
  place,
  pick,
  color,
  edit,
  search,
}: {
  items: Item[];
  place: Place;
  pick: (place: Place) => void;
  color: (project: string) => string;
  edit: (i: Item) => void;
  search: () => void;
}) {
  const { project, loose, own } = lookUp(items, place),
    all = items.filter((i) => i.kind === "project"),
    [old, look] = useState(project?.status === "Archived"),
    [closed, fold] = useState<string[]>([]),
    projects = all.filter((i) => (i.status === "Archived") === old),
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
              aria-current={p === project ? "true" : undefined}
              onClick={to({ project: p.id })}
            >
              <Mark title={p.title} color={color(p.id)} />
              <span>{p.title}</span>
              <Count
                n={count(
                  items.filter((i) => i.kind === "task" && i.project === p.id),
                )}
              />
            </button>
          ))}
          {loose.length > 0 && !old && (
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
      {project && (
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
      <button className="new" onClick={() => edit(blank("project"))}>
        <Plus />
        Dự án mới
      </button>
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
}: {
  task: Item;
  today: string;
  shade?: string;
  selected: boolean;
  act: TaskActions;
}) {
  const done = !open(task),
    part = progress(task),
    Icon = stageIcons[task.status],
    left = task.date && !done ? daysUntil(task.date, today) : null;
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
            <b className={done ? "strike" : ""}>
              {task.title}
              {task.focus && <Star className="star" aria-label="Ưu tiên" />}
            </b>
            {task.group && <small>{task.group}</small>}
          </button>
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
}: {
  tasks: Item[];
  today: string;
  groups: Map<string, string>;
  selected?: string;
  act: TaskActions;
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
}) {
  const { project, own } = lookUp(items, place),
    synced = useSync((s) => s.lastSyncedAt),
    trouble = useSyncTrouble(),
    [preferred, view] = useState(savedView),
    // There is no board without a project, nor of what is done.
    list = preferred || !project || place.done,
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
    <div className="projectPage">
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
        {project && !place.done && (
          <div className="segments">
            {["Bảng", "Danh sách"].map((x, j) => (
              <button
                key={x}
                className={preferred === !!j ? "on" : ""}
                aria-pressed={preferred === !!j}
                onClick={() => {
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
          key={project.id}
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
    </div>
  );
}
