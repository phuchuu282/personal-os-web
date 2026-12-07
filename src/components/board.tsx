import { useState } from "react";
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
import { GripVertical } from "lucide-react";
import { fmt, stages, type Item } from "../lib/data";
import { vi } from "../lib/vi";
import type { Move } from "../lib/board";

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
function Text({ item }: { item: Item }) {
  return (
    <span className="grow text-left">
      {item.title}
      <small>
        {vi(item.priority)} · {fmt(item.date)}
      </small>
    </span>
  );
}
function Card({
  item,
  edit,
  line,
  selected,
}: {
  item: Item;
  edit: (i: Item) => void;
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
      aria-label={"Di chuyển " + item.title}
      aria-description="Kéo để di chuyển. Bấm để mở chi tiết và ghi chú."
      onClick={() => edit(item)}
      onContextMenu={(e) => e.preventDefault()}
      className={
        "card boardCard " +
        (selected ? "selected " : "") +
        (d.isDragging ? "dragSource " : "") +
        (line ? "insertBefore" : "")
      }
    >
      <GripVertical />
      <Text item={item} />
    </button>
  );
}
function Column({
  status,
  children,
  end,
}: {
  status: string;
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
      <h3>{vi(status)}</h3>
      {children}
      <div className={end ? "insertEnd" : ""} />
    </section>
  );
}
export function Board({
  tasks,
  edit,
  move,
  selected,
}: {
  tasks: Item[];
  edit: (i: Item) => void;
  move: (m: Move) => void;
  selected?: string;
}) {
  const [id, start] = useState(""),
    [drop, mark] = useState<Move | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 180, tolerance: 9 },
    }),
  );
  const active = tasks.find((i) => i.id === id);
  function reset() {
    start("");
    mark(null);
  }
  return (
    <>
      <small className="boardHelp">
        Kéo thẻ để đổi cột hoặc thứ tự. Bấm để mở chi tiết và ghi chú. Trên màn
        hình cảm ứng, nhấn giữ rồi kéo.
      </small>
      <DndContext
        sensors={sensors}
        collisionDetection={locate}
        onDragStart={(e) => start(String(e.active.id))}
        onDragMove={(e) => mark(target(e))}
        onDragCancel={reset}
        onDragEnd={(e) => {
          const m = target(e);
          reset();
          if (!m || !active) return;
          const column = tasks.filter((i) => i.status === active.status);
          const next =
            column[column.findIndex((i) => i.id === active.id) + 1]?.id ?? null;
          if (active.status !== m.status || next !== m.before) move(m);
        }}
      >
        <div className={"tiles board " + (active ? "dragging" : "")}>
          {stages.map((s) => (
            <Column key={s} status={s} end={drop?.status === s && !drop.before}>
              {tasks
                .filter((i) => i.status === s)
                .map((i) => (
                  <Card
                    key={i.id}
                    item={i}
                    edit={edit}
                    line={drop?.before === i.id}
                    selected={i.id === selected}
                  />
                ))}
            </Column>
          ))}
        </div>
        <DragOverlay dropAnimation={null}>
          {active ? (
            <div className="card boardCard floating">
              <GripVertical />
              <Text item={active} />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </>
  );
}
