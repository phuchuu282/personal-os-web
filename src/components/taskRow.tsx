import { useEffect, useRef, useState } from "react";
import { CalendarArrowUp, Check, Star, Trash2 } from "lucide-react";
import { type Item, near } from "../lib/data";

/** Where a menu belongs: beside this element, or at the mouse. */
export interface Anchor {
  box: DOMRect;
  mouse?: { x: number; y: number };
}
export interface TaskActions {
  open: (i: Item) => void;
  toggle: (i: Item) => void;
  tomorrow: (i: Item) => void;
  remove: (i: Item) => void;
  menu: (i: Item, at: Anchor) => void;
}

/** One finger on a row: where it began, and what came of it. */
interface Touching {
  x: number;
  y: number;
  from: number;
  way: "" | "side" | "held";
}

/** Holding a finger this long opens the menu. */
export const HOLD = 450;
/** How far the row moves to show the buttons behind it. */
const BUTTONS = 132,
  /** Pulling it this far to the right is enough to tick it off. */
  TICK = 84;

/**
 * What fingers can do with a task in a list: right ticks it off, left shows two buttons,
 * holding opens the menu. With a mouse the menu is on the right button.
 */
export function Swipe({
  task,
  className = "",
  selected,
  act,
  children,
}: {
  task: Item;
  className?: string;
  selected?: boolean;
  act: TaskActions;
  /** `press` makes a click close the buttons first, if they are open. */
  children: (press: (run: (i: Item) => void) => () => void) => React.ReactNode;
}) {
  const row = useRef<HTMLDivElement>(null),
    touch = useRef<Touching | null>(null),
    hold = useRef<ReturnType<typeof setTimeout>>(undefined),
    // The click that follows a gesture means nothing.
    ignore = useRef(false),
    byTouch = useRef(false),
    [x, shift] = useState(0),
    [moving, move] = useState(false);

  useEffect(() => () => clearTimeout(hold.current), []);
  useEffect(() => {
    if (x !== -BUTTONS) return;
    const away = (e: PointerEvent) => {
      if (!row.current?.contains(e.target as Node)) shift(0);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [x]);

  function end(commit: boolean) {
    clearTimeout(hold.current);
    const t = touch.current;
    touch.current = null;
    move(false);
    if (t?.way !== "side") return;
    if (commit && x > TICK) act.toggle(task);
    shift(commit && x < -BUTTONS / 2 ? -BUTTONS : 0);
  }
  const button = (run: (i: Item) => void) => () => {
    shift(0);
    run(task);
  };

  return (
    <div
      ref={row}
      className={"swipe " + (x ? "open" : "")}
      onPointerDownCapture={() => (ignore.current = false)}
      onClickCapture={(e) => {
        if (!ignore.current) return;
        ignore.current = false;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <div className={"tick " + (x > TICK ? "ready" : "")} aria-hidden="true">
        <Check />
      </div>
      <div className="behind" inert={x !== -BUTTONS}>
        <button
          aria-label={"Dời " + task.title + " sang ngày mai"}
          onClick={button(act.tomorrow)}
        >
          <CalendarArrowUp />
        </button>
        <button
          aria-label={"Xóa " + task.title}
          className="danger"
          onClick={button(act.remove)}
        >
          <Trash2 />
        </button>
      </div>
      <div
        className={
          "task " +
          (moving ? "moving " : "") +
          (selected ? "selected " : "") +
          className
        }
        style={x ? { transform: `translateX(${x}px)` } : undefined}
        onPointerDown={(e) => {
          byTouch.current = e.pointerType !== "mouse";
          if (!byTouch.current || !e.isPrimary) return;
          const t: Touching = {
            x: e.clientX,
            y: e.clientY,
            from: x,
            way: "",
          };
          touch.current = t;
          hold.current = setTimeout(() => {
            t.way = "held";
            ignore.current = true;
            shift(0);
            act.menu(task, { box: row.current!.getBoundingClientRect() });
          }, HOLD);
        }}
        onPointerMove={(e) => {
          const t = touch.current;
          if (!t || t.way === "held") return;
          const dx = e.clientX - t.x,
            dy = e.clientY - t.y;
          if (!t.way) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 10) return;
            clearTimeout(hold.current);
            if (Math.abs(dy) > Math.abs(dx)) return void (touch.current = null);
            t.way = "side";
            ignore.current = true;
            move(true);
            e.currentTarget.setPointerCapture(e.pointerId);
          }
          shift(Math.max(-BUTTONS * 1.3, Math.min(TICK * 1.5, t.from + dx)));
        }}
        onPointerUp={() => end(true)}
        onPointerCancel={() => end(false)}
        onContextMenu={(e) => {
          e.preventDefault();
          if (!byTouch.current)
            act.menu(task, {
              box: row.current!.getBoundingClientRect(),
              mouse: { x: e.clientX, y: e.clientY },
            });
        }}
      >
        {children((run) => () => (x ? shift(0) : run(task)))}
      </div>
    </div>
  );
}

export function TaskRow({
  task,
  today,
  project,
  color,
  selected,
  act,
}: {
  task: Item;
  today: string;
  project?: string;
  color: string;
  selected?: boolean;
  act: TaskActions;
}) {
  const done = task.status === "Done",
    late = !!task.date && task.date < today && !done;
  return (
    <Swipe {...{ task, selected, act }}>
      {(press) => (
        <>
          <button
            className={"check " + (done ? "done" : "")}
            aria-label={"Đổi trạng thái " + task.title}
            onClick={press(act.toggle)}
          >
            {done && <Check />}
          </button>
          <button
            className={"title " + (done ? "strike" : "")}
            onClick={press(act.open)}
          >
            <span>{task.title}</span>
            <small>
              <i style={{ background: color }} />
              {project || "Chưa thuộc dự án"}
              {task.date && task.date !== today && (
                <span className={late ? "red" : ""}>
                  {" "}
                  · {near(task.date, today)}
                </span>
              )}
            </small>
          </button>
          {task.focus && <Star className="star" aria-label="Ưu tiên" />}
        </>
      )}
    </Swipe>
  );
}
