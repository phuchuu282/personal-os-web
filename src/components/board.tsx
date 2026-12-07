import { useRef, useState } from "react";
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragMoveEvent,
} from "@dnd-kit/core";
import { AlignLeft, Calendar, Flag, SquareCheck } from "lucide-react";
import { boxes } from "../lib/blocks";
import { near, stages, type Item } from "../lib/data";
import { vi } from "../lib/vi";
import type { Move } from "../lib/board";
import { HOLD, type TaskActions } from "./taskRow";

const dots: Record<string, string> = {
    Todo: "#8e8e98",
    "In Progress": "#0a84ff",
    Done: "#30d158",
  },
  /** Holding a card this long picks it up. */
  PICK_UP = 180;

const locate: CollisionDetection = (args) => {
  const hit = pointerWithin(args)[0],
    point = args.pointerCoordinates;
  if (!hit?.data || !point) return [];
  const column = hit.data.droppableContainer.node.current as HTMLElement | null;
  const before =
    Array.from(column?.querySelectorAll<HTMLElement>("[data-task]") ?? []).find(
      (el) => {
        const box = el.getBoundingClientRect();
        return (
          el.dataset.task !== args.active.id &&
          point.y < box.top + box.height / 2
        );
      },
    )?.dataset.task ?? null;
  return [{ ...hit, data: { ...hit.data, before } }];
};
function target(e: DragMoveEvent): Move | null {
  const hit = e.collisions?.[0];
  return hit
    ? {
        action: "move",
        id: String(e.active.id),
        status: String(hit.id),
        before: hit.data?.before ?? null,
      }
    : null;
}
function Text({ item, today }: { item: Item; today: string }) {
  const done = item.status === "Done",
    late = item.date < today ? "red" : item.date === today ? "gold" : "",
    steps = boxes(item.body);
  return (
    <>
      <b className={done ? "strike" : ""}>{item.title}</b>
      <small>
        {item.date && (
          <span className={done ? "" : late}>
            <Calendar />
            {near(item.date, today)}
          </span>
        )}
        {item.priority === "High" && !done && (
          <span className="red">
            <Flag />
            Cao
          </span>
        )}
        {steps.all ? (
          <span>
            <SquareCheck />
            {steps.done}/{steps.all}
          </span>
        ) : (
          item.body.trim() && (
            <span>
              <AlignLeft />
              Ghi chú
            </span>
          )
        )}
        {item.group && <span># {item.group}</span>}
      </small>
    </>
  );
}
function Card({
  item,
  today,
  act,
  line,
  selected,
}: {
  item: Item;
  today: string;
  act: TaskActions;
  line: boolean;
  selected: boolean;
}) {
  const d = useDraggable({ id: item.id });
  return (
    <button
      type="button"
      ref={d.setNodeRef}
      data-task={item.id}
      {...d.attributes}
      {...d.listeners}
      aria-description="Bấm để mở chi tiết. Kéo để di chuyển."
      onClick={() => act.open(item)}
      onContextMenu={(e) => {
        e.preventDefault();
        // After holding a finger the menu comes with letting go, see onDragEnd.
        if (!d.isDragging)
          act.menu(item, {
            box: e.currentTarget.getBoundingClientRect(),
            mouse: { x: e.clientX, y: e.clientY },
          });
      }}
      className={
        "boardCard " +
        (selected ? "selected " : "") +
        (d.isDragging ? "dragSource " : "") +
        (line ? "insertBefore" : "")
      }
    >
      <Text {...{ item, today }} />
    </button>
  );
}
function Column({
  status,
  count,
  children,
  end,
}: {
  status: string;
  count: number;
  children: React.ReactNode;
  end: boolean;
}) {
  const d = useDroppable({ id: status });
  return (
    <section
      ref={d.setNodeRef}
      aria-label={vi(status)}
      className={"column " + (d.isOver ? "active" : "")}
    >
      <h3>
        <i style={{ background: dots[status] }} />
        {vi(status)}
        <span>{count}</span>
      </h3>
      {children}
      <div className={end ? "insertEnd" : ""} />
    </section>
  );
}
export function Board({
  tasks,
  today,
  act,
  move,
  selected,
}: {
  tasks: Item[];
  today: string;
  act: TaskActions;
  move: (m: Move) => void;
  selected?: string;
}) {
  const [id, start] = useState(""),
    [drop, mark] = useState<Move | null>(null),
    pickedUp = useRef(0);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: PICK_UP, tolerance: 9 },
    }),
  );
  const active = tasks.find((i) => i.id === id);
  function reset() {
    start("");
    mark(null);
  }
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={locate}
      onDragStart={(e) => {
        pickedUp.current = performance.now();
        start(String(e.active.id));
      }}
      onDragMove={(e) => mark(target(e))}
      onDragCancel={reset}
      onDragEnd={(e) => {
        const m = target(e);
        reset();
        if (!active) return;
        // Held without moving: a slow tap, or a wish for the menu.
        if (
          "touches" in e.activatorEvent &&
          Math.hypot(e.delta.x, e.delta.y) < 8
        ) {
          const box = document
            .querySelector(`[data-task="${active.id}"]`)
            ?.getBoundingClientRect();
          if (performance.now() - pickedUp.current < HOLD - PICK_UP)
            act.open(active);
          else if (box) act.menu(active, { box });
          return;
        }
        if (!m) return;
        const column = tasks.filter((i) => i.status === active.status);
        const next =
          column[column.findIndex((i) => i.id === active.id) + 1]?.id ?? null;
        if (active.status !== m.status || next !== m.before) move(m);
      }}
    >
      <div className={"board " + (active ? "dragging" : "")}>
        {stages.map((s) => {
          const column = tasks.filter((i) => i.status === s);
          return (
            <Column
              key={s}
              status={s}
              count={column.length}
              end={drop?.status === s && !drop.before}
            >
              {column.map((i) => (
                <Card
                  key={i.id}
                  item={i}
                  line={drop?.before === i.id}
                  selected={i.id === selected}
                  {...{ today, act }}
                />
              ))}
            </Column>
          );
        })}
      </div>
      <DragOverlay dropAnimation={null}>
        {active ? (
          <div className="boardCard floating">
            <Text item={active} today={today} />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
