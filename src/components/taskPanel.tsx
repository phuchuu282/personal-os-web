import { useRef, useState } from "react";
import {
  ArrowUpRight,
  Calendar,
  CalendarArrowUp,
  Check,
  ChevronDown,
  ChevronsRight,
  CircleDashed,
  CircleOff,
  Ellipsis,
  Flag,
  Layers,
  Maximize2,
  Minimize2,
  Plus,
  RotateCcw,
  Star,
  Tags,
  Trash2,
  X,
} from "lucide-react";
import { type Item, stages } from "../lib/data";
import { PHONE, useMedia } from "../lib/media";
import { vi } from "../lib/vi";
import { Editor } from "./editor";
import { Choice, Pop } from "./pop";
import { CloseSheet, Sheet } from "./sheet";
import { Group, Mark, Priority, Stage } from "./tags";

const whole = (date: string, month: "long" | "short") =>
  new Date(date + "T12:00").toLocaleDateString("vi-VN", {
    day: "numeric",
    month,
    year: "numeric",
  });

function Property({
  Icon,
  name,
  children,
}: {
  Icon: typeof Star;
  name: string;
  children: React.ReactNode;
}) {
  return (
    <div className="property">
      <span>
        <Icon />
        {name}
      </span>
      {children}
    </div>
  );
}

/**
 * One task as a page, beside the others. Every change is saved at once, so closing it never
 * loses anything.
 */
export function TaskPanel({
  task,
  projects,
  groups,
  color,
  update,
  toggle,
  tomorrow,
  remove,
  createProject,
  openProject,
  close,
}: {
  task: Item;
  projects: Item[];
  /** Those of its project, with their shades. */
  groups: Map<string, string>;
  color: (project: string) => string;
  /** Returns whether it is saved. */
  update: (changes: Partial<Item>) => boolean;
  toggle: () => void;
  tomorrow: () => void;
  remove: () => void;
  createProject: (title: string) => void;
  openProject: () => void;
  close: () => void;
}) {
  // A task needs a title, so an empty one stays here and is not saved.
  const [title, write] = useState<string | null>(null),
    [saved, note] = useState(true),
    [large, enlarge] = useState(false),
    [more, open] = useState<HTMLElement | null>(null),
    search = useRef<HTMLInputElement>(null),
    phone = useMedia(PHONE),
    done = task.status === "Done",
    project = projects.find((p) => p.id === task.project),
    change = (changes: Partial<Item>) => note(update(changes)),
    act = (run: () => void) => () => {
      open(null);
      run();
    },
    none = (name: string) => (
      <>
        <CircleOff />
        {name}
      </>
    );
  return (
    <Sheet
      title={"Chi tiết: " + task.title}
      className={"details " + (large ? "large" : "")}
      close={close}
      bar={
        <>
          <CloseSheet className="tool">
            {phone ? <ChevronDown /> : <ChevronsRight />}
          </CloseSheet>
          {!phone && (
            <button
              className="tool"
              aria-label={large ? "Thu nhỏ" : "Phóng to"}
              title={large ? "Thu nhỏ" : "Phóng to"}
              onClick={() => enlarge(!large)}
            >
              {large ? <Minimize2 /> : <Maximize2 />}
            </button>
          )}
          <small className={saved ? "" : "red"}>
            {saved ? "Đã lưu" : "Chưa lưu được"}
          </small>
          <button
            className={"finish " + (done ? "again" : "")}
            onClick={toggle}
          >
            {done ? <RotateCcw /> : <Check />}
            {done ? "Làm lại" : "Xong"}
          </button>
          <button
            className="tool"
            aria-label="Thao tác khác"
            title="Thao tác khác"
            aria-haspopup="dialog"
            onClick={(e) => open(e.currentTarget)}
          >
            <Ellipsis />
          </button>
          {more && (
            <Pop title="Công việc này" at={more} close={() => open(null)}>
              <button className="option" onClick={act(tomorrow)}>
                <CalendarArrowUp />
                Dời sang ngày mai
              </button>
              <button className="option red" onClick={act(remove)}>
                <Trash2 />
                Xóa công việc
              </button>
            </Pop>
          )}
        </>
      }
    >
      <div className="page">
        <textarea
          className="name"
          aria-label="Tiêu đề"
          rows={1}
          value={title ?? task.title}
          onChange={(e) => {
            // It may take several lines on screen, but a title has only one.
            const text = e.target.value.replace(/\n/g, " ");
            write(text);
            if (text.trim()) change({ title: text.trim() });
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing)
              e.currentTarget.blur();
          }}
          onBlur={() => write(null)}
        />
        <Property Icon={CircleDashed} name="Trạng thái">
          <Choice
            label="Trạng thái"
            value={task.status}
            options={stages.map((s) => ({
              value: s,
              name: vi(s),
              show: <Stage status={s} />,
            }))}
            choose={(status) => change({ status })}
          >
            <Stage status={task.status} />
          </Choice>
        </Property>
        <Property Icon={Calendar} name="Hạn">
          <span className="value date">
            {task.date ? (
              whole(task.date, phone ? "short" : "long")
            ) : (
              <span className="nothing">Chưa có</span>
            )}
            <input
              type="date"
              aria-label="Hạn"
              value={task.date}
              onChange={(e) => change({ date: e.target.value })}
            />
            {task.date && (
              <button
                className="tool"
                aria-label="Bỏ hạn"
                title="Bỏ hạn"
                onClick={() => change({ date: "" })}
              >
                <X />
              </button>
            )}
          </span>
        </Property>
        <Property Icon={Flag} name="Mức ưu tiên">
          <Choice
            label="Mức ưu tiên"
            value={task.priority}
            options={(["High", "Medium", "Low"] as const).map((p) => ({
              value: p,
              name: vi(p),
              show: <Priority level={p} />,
            }))}
            choose={(p) => change({ priority: p as Item["priority"] })}
          >
            <Priority level={task.priority} />
          </Choice>
        </Property>
        <Property Icon={Layers} name="Dự án">
          <Choice
            label="Dự án"
            value={task.project}
            hint="Tìm hoặc tạo dự án…"
            search={search}
            options={[
              ...projects
                .filter((p) => p.status !== "Archived" || p === project)
                .map((p) => ({
                  value: p.id,
                  name: p.title,
                  show: (
                    <>
                      <Mark title={p.title} color={color(p.id)} />
                      <span>{p.title}</span>
                    </>
                  ),
                })),
              {
                value: "",
                name: "Không thuộc dự án",
                show: none("Không thuộc dự án"),
              },
            ]}
            choose={(id) => change({ project: id })}
            create={createProject}
            extra={(leave) => (
              <>
                <hr />
                {project && (
                  <button
                    className="option"
                    onClick={() => {
                      leave();
                      openProject();
                    }}
                  >
                    <ArrowUpRight />
                    <span>Mở trang {project.title}</span>
                  </button>
                )}
                <button
                  className="option"
                  onClick={() => search.current?.focus()}
                >
                  <Plus />
                  Dự án mới
                </button>
              </>
            )}
          >
            {project ? (
              <>
                <Mark title={project.title} color={color(project.id)} />
                <b>{project.title}</b>
              </>
            ) : (
              <span className="nothing">Chưa có</span>
            )}
          </Choice>
        </Property>
        {project && (
          <Property Icon={Tags} name="Nhóm việc">
            <Choice
              label="Nhóm việc"
              value={task.group}
              hint="Tìm hoặc tạo nhóm…"
              options={[
                ...[...groups].map(([name, shade]) => ({
                  value: name,
                  name,
                  show: <Group {...{ name, shade }} />,
                })),
                {
                  value: "",
                  name: "Không có nhóm",
                  show: none("Không có nhóm"),
                },
              ]}
              choose={(group) => change({ group })}
              create={(group) => change({ group })}
            >
              {task.group ? (
                <Group name={task.group} shade={groups.get(task.group)} />
              ) : (
                <span className="nothing">Chưa có</span>
              )}
            </Choice>
          </Property>
        )}
        <Property Icon={Star} name="Ưu tiên trong ngày">
          <button
            className="value"
            role="checkbox"
            aria-checked={task.focus}
            aria-label="Ưu tiên trong ngày"
            onClick={() => change({ focus: !task.focus })}
          >
            <span className="box">
              <Check />
            </span>
          </button>
        </Property>
        <hr />
        <Editor value={task.body} save={(body) => change({ body })} />
      </div>
    </Sheet>
  );
}
