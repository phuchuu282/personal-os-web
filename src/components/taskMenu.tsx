import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowRightLeft,
  CalendarArrowUp,
  CircleCheck,
  CircleDashed,
  Star,
  StarOff,
  Trash2,
} from "lucide-react";
import { type Item, near } from "../lib/data";
import { vi } from "../lib/vi";
import type { Anchor, TaskActions } from "./taskRow";

/** Quick actions for one task. After holding it, the task itself stays in view above. */
export function TaskMenu({
  task,
  at,
  today,
  act,
  stage,
  star,
  close,
}: {
  task: Item;
  at: Anchor;
  today: string;
  act: TaskActions;
  stage: (i: Item, status: string) => void;
  star: (i: Item) => void;
  close: () => void;
}) {
  const menu = useRef<HTMLDivElement>(null),
    pressed = useRef(false),
    [place, set] = useState<React.CSSProperties>({ visibility: "hidden" }),
    done = task.status === "Done",
    other = task.status === "In Progress" ? "Todo" : "In Progress",
    starred = task.focus && task.date === today;

  useLayoutEffect(() => {
    // Not its rectangle, which is still small from the animation.
    const { offsetWidth: width, offsetHeight: height } = menu.current!,
      left = at.mouse?.x ?? at.box.left,
      below = at.mouse?.y ?? at.box.bottom + 12,
      above = (at.mouse?.y ?? at.box.top - 12) - height,
      fit = (n: number, max: number) => Math.max(12, Math.min(n, max - 12));
    set({
      left: fit(left, innerWidth - width),
      top: fit(
        below + height > innerHeight - 12 && above > 12 ? above : below,
        innerHeight - height,
      ),
    });
  }, [at]);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    menu.current!.querySelector("button")?.focus({ preventScroll: true });
    return () => before?.focus({ preventScroll: true });
  }, []);

  const item = (
    Icon: typeof Star,
    text: string,
    run: () => void,
    className = "",
  ) => (
    <button
      role="menuitem"
      className={className}
      onClick={() => {
        close();
        run();
      }}
    >
      <Icon />
      {text}
    </button>
  );
  return (
    <div
      className={"menuLayer " + (at.mouse ? "" : "held")}
      onPointerDownCapture={() => (pressed.current = true)}
      onClickCapture={(e) => {
        // Letting go of the task that was held is not a tap on the menu.
        if (e.detail && !pressed.current) e.stopPropagation();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        close();
      }}
    >
      {!at.mouse && (
        <div
          className="lifted"
          style={{
            left: at.box.left,
            top: at.box.top,
            width: at.box.width,
            minHeight: at.box.height,
          }}
        >
          {task.title}
          <small>
            {vi(task.status)}
            {task.date && " · " + near(task.date, today)}
          </small>
        </div>
      )}
      <div
        ref={menu}
        className="menu glass"
        role="menu"
        aria-label={task.title}
        style={place}
        onKeyDown={(e) => {
          if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
          e.preventDefault();
          const all = [...menu.current!.querySelectorAll("button")],
            n = all.indexOf(document.activeElement as HTMLButtonElement);
          all.at((n + (e.key === "ArrowDown" ? 1 : -1)) % all.length)?.focus();
        }}
      >
        {item(
          done ? CircleDashed : CircleCheck,
          done ? "Chưa xong" : "Đánh dấu xong",
          () => act.toggle(task),
        )}
        {item(ArrowRightLeft, "Chuyển sang " + vi(other), () =>
          stage(task, other),
        )}
        {item(CalendarArrowUp, "Dời sang ngày mai", () => act.tomorrow(task))}
        {item(
          starred ? StarOff : Star,
          starred ? "Bỏ ưu tiên" : "Ưu tiên hôm nay",
          () => star(task),
        )}
        <hr />
        {item(Trash2, "Xóa", () => act.remove(task), "red")}
      </div>
    </div>
  );
}
