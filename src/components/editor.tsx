import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDown,
  ArrowUp,
  Bold,
  GripVertical,
  Heading,
  List,
  ListOrdered,
  Minus,
  Plus,
  SquareCheck,
  TextQuote,
  Trash2,
  Type,
} from "lucide-react";
import { type Node, type NodeType, Slice } from "prosemirror-model";
import {
  type Command,
  EditorState,
  Selection,
  TextSelection,
} from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import {
  moveBlock,
  moveBy,
  removeBlock,
  turnInto,
  writeBelow,
} from "../lib/editor/commands";
import {
  bullet,
  heading,
  line,
  number,
  para,
  quote,
  toBody,
  toDoc,
  todo,
} from "../lib/editor/document";
import {
  blockAt,
  bold,
  inSteps,
  plugins,
  slashAt,
  todoView,
} from "../lib/editor/plugins";
import { useKeyboard } from "../lib/keyboard";
import { PHONE, useMedia } from "../lib/media";
import { fold } from "../lib/vi";

const rule: Command = (state, dispatch) => {
  const { $from } = state.selection,
    empty = !$from.parent.content.size,
    at = empty ? $from.before(1) : $from.after(1),
    tr = empty
      ? state.tr.replaceWith(at, $from.after(1), [line.create(), para.create()])
      : state.tr.insert(at, [line.create(), para.create()]);
  dispatch?.(
    tr.setSelection(TextSelection.create(tr.doc, at + 2)).scrollIntoView(),
  );
  return true;
};
const kinds: [Icon: typeof Type, name: string, sign: string, run: Command][] = [
  [Type, "Văn bản", "", turnInto(para)],
  [Heading, "Đầu mục", "#", turnInto(heading)],
  [SquareCheck, "Việc nhỏ có ô tick", "[]", turnInto(todo)],
  [List, "Danh sách", "-", turnInto(bullet)],
  [ListOrdered, "Danh sách số", "1.", turnInto(number)],
  [TextQuote, "Trích dẫn", ">", turnInto(quote)],
  [Minus, "Đường kẻ", "---", rule],
];
const matching = (query: string) =>
  kinds.filter(([, name]) => fold(name).includes(fold(query.trim())));

/** Pressed once more it goes back to ordinary text. */
const either =
  (type: NodeType): Command =>
  (state, dispatch) =>
    turnInto(state.selection.$from.parent.type === type ? para : type)(
      state,
      dispatch,
    );

/** Pressing a button must not take the cursor out of the text. */
const stay = (e: React.MouseEvent) => e.preventDefault();
function Tool({
  Icon,
  label,
  click,
}: {
  Icon: typeof Type;
  label: string;
  click: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onMouseDown={stay}
      onClick={click}
    >
      <Icon />
    </button>
  );
}
/** There is no empty line at the end to go on writing. */
const full = ({ lastChild }: Node) =>
  lastChild!.type === line || !!lastChild!.content.size;

/** The menu behind "/", or behind the handle of a block. */
interface Menu {
  /** In the window; `top` is the upper edge of what it belongs to, `bottom` the lower. */
  at: { left: number; top: number; bottom: number };
  /** "/" and what follows it, which goes away with the choice. */
  slash?: { from: number; to: number; query: string };
  block?: number;
}
/** The block under the mouse, seen from the frame around the text. */
interface Handle {
  pos: number;
  index: number;
  top: number;
}

/** Writes Markdown without showing it: every line is a block of its own, as in Notion. */
export function Editor({
  value,
  save,
}: {
  value: string;
  save: (body: string) => void;
}) {
  const frame = useRef<HTMLDivElement>(null),
    host = useRef<HTMLDivElement>(null),
    list = useRef<HTMLDivElement>(null),
    view = useRef<EditorView>(null),
    /** The text as this editor knows it. Anything else came from another device. */
    known = useRef(value),
    send = useRef(save),
    phone = useMedia(PHONE),
    keyboard = useKeyboard(),
    [menu, show] = useState<Menu | null>(null),
    [chosen, choose] = useState(0),
    [writing, write] = useState(false),
    [handle, hover] = useState<Handle | null>(null),
    /** Where the block that is being dragged would go: its number and the height. */
    [drop, aim] = useState<{ to: number; top: number } | null>(null),
    [more, invite] = useState(() => full(toDoc(value))),
    // The "/" whose menu was closed stays closed.
    dismissed = useRef(-1),
    offered = menu?.slash ? matching(menu.slash.query) : kinds;

  function pick(n: number) {
    const v = view.current!;
    if (menu?.slash)
      v.dispatch(v.state.tr.delete(menu.slash.from, menu.slash.to));
    offered[n][3](v.state, v.dispatch, v);
    show(null);
    v.focus();
  }
  const press = useRef<(e: KeyboardEvent) => boolean>(() => false);
  useEffect(() => {
    send.current = save;
    press.current = (e) => {
      if (!menu || !offered.length || e.isComposing) return false;
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (step) choose((chosen + step + offered.length) % offered.length);
      else if (e.key === "Enter" || e.key === "Tab") pick(chosen);
      else if (e.key === "Escape") {
        dismissed.current = menu.slash?.from ?? -1;
        show(null);
      } else return false;
      return true;
    };
  });

  useEffect(() => {
    const v = new EditorView(host.current, {
      state: EditorState.create({
        doc: toDoc(known.current),
        plugins: plugins(),
      }),
      attributes: {
        class: "writing",
        "aria-label": "Ghi chú công việc",
        "aria-multiline": "true",
        role: "textbox",
        spellcheck: "false",
      },
      nodeViews: { todo: todoView },
      handleKeyDown: (_v, e) => {
        if (!press.current(e)) return false;
        e.preventDefault();
        return true;
      },
      handleDOMEvents: {
        focus: () => write(true),
        blur: () => {
          write(false);
          show((m) => (m?.slash ? null : m));
        },
      },
      dispatchTransaction(tr) {
        const state = v.state.apply(inSteps(tr));
        v.updateState(state);
        if (tr.docChanged) {
          invite(full(state.doc));
          hover(null);
          const body = toBody(state.doc);
          if (body !== known.current && !tr.getMeta("remote")) {
            known.current = body;
            send.current(body);
          }
        }
        const slash = slashAt(state);
        if (slash?.from !== dismissed.current) dismissed.current = -1;
        if (slash && dismissed.current < 0 && v.hasFocus()) {
          const { left, top, bottom } = v.coordsAtPos(slash.from);
          show({ at: { left, top, bottom }, slash });
          choose(0);
        } else show((m) => (m?.slash ? null : m));
      },
    });
    view.current = v;
    return () => v.destroy();
  }, []);
  useEffect(() => {
    const v = view.current!;
    if (value === known.current) return;
    known.current = value;
    const { doc, tr, selection } = v.state;
    tr.replace(0, doc.content.size, new Slice(toDoc(value).content, 0, 0));
    tr.setSelection(
      Selection.near(
        tr.doc.resolve(Math.min(selection.from, tr.doc.content.size)),
      ),
    );
    v.dispatch(tr.setMeta("remote", true).setMeta("addToHistory", false));
  }, [value]);
  // The cursor stays above the keyboard and the buttons on it.
  useEffect(() => {
    const space = {
      top: 60,
      right: 0,
      bottom: phone ? keyboard + 70 : 40,
      left: 0,
    };
    view.current!.setProps({ scrollMargin: space, scrollThreshold: space });
  }, [phone, keyboard]);

  useLayoutEffect(() => {
    const el = list.current;
    if (!menu || !el) return;
    const end = innerHeight - (keyboard ? keyboard + 52 : 0) - 8,
      below = end - menu.at.bottom - 6,
      above = menu.at.top - 14,
      // With "/" it gets shorter while typing, and should not jump then.
      need = menu.slash ? Math.min(el.scrollHeight, 250) : el.scrollHeight,
      up = below < need && above > below;
    el.style.maxHeight = Math.max(120, up ? above : below) + "px";
    el.style.left =
      Math.max(8, Math.min(menu.at.left, innerWidth - el.offsetWidth - 8)) +
      "px";
    el.style.top = up ? "auto" : menu.at.bottom + 6 + "px";
    el.style.bottom = up ? innerHeight - menu.at.top + 6 + "px" : "auto";
  }, [menu, keyboard, offered.length]);
  useEffect(() => {
    list.current?.querySelector(".hot")?.scrollIntoView({ block: "nearest" });
  }, [chosen]);
  const pinned = menu?.block;
  useEffect(() => {
    if (pinned === undefined) return;
    const away = (e: Event) => {
      if (e instanceof KeyboardEvent) {
        if (e.key !== "Escape") return;
        e.preventDefault();
      } else if (list.current?.contains(e.target as Element)) return;
      show(null);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", away, true);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", away, true);
    };
  }, [pinned]);

  const run = (command: Command) => {
    const v = view.current!;
    command(v.state, v.dispatch, v);
    v.focus();
  };
  /** Where on the page a block begins, seen from the frame. */
  const inFrame = (y: number) => y - frame.current!.getBoundingClientRect().top;

  function grab(e: React.PointerEvent<HTMLButtonElement>) {
    if (e.button || !handle) return;
    e.preventDefault();
    const grip = e.currentTarget,
      { pos } = handle,
      from = e.clientY;
    let to: number | null = null,
      moved = false;
    grip.setPointerCapture(e.pointerId);
    const move = (e: PointerEvent) => {
        if (!moved && Math.abs(e.clientY - from) < 5) return;
        moved = true;
        const v = view.current!,
          over = blockAt(v, e.clientY)!,
          half = e.clientY > over.box.top + over.box.height / 2;
        to = over.index + (half ? 1 : 0);
        aim({ to, top: inFrame(half ? over.box.bottom : over.box.top) });
      },
      end = (e: PointerEvent) => {
        grip.removeEventListener("pointermove", move);
        grip.removeEventListener("pointerup", end);
        grip.removeEventListener("pointercancel", end);
        aim(null);
        const v = view.current!;
        if (e.type === "pointerup" && to !== null) {
          const tr = moveBlock(v.state, pos, to);
          if (tr) v.dispatch(tr);
        } else if (e.type === "pointerup") {
          const { left, top, bottom } = grip.getBoundingClientRect(),
            near = Selection.near(v.state.doc.resolve(pos));
          v.dispatch(v.state.tr.setSelection(near));
          show({ at: { left, top, bottom }, block: pos });
          choose(-1);
        }
      };
    grip.addEventListener("pointermove", move);
    grip.addEventListener("pointerup", end);
    grip.addEventListener("pointercancel", end);
  }
  return (
    <div
      className="editor"
      ref={frame}
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse" || drop || menu || phone) return;
        const over = blockAt(view.current!, e.clientY);
        if (!over || e.clientY > over.box.bottom + 8) return hover(null);
        // Beside the first line of the block.
        const style = getComputedStyle(over.dom);
        hover({
          pos: over.pos,
          index: over.index,
          top:
            inFrame(over.box.top) +
            parseFloat(style.paddingTop) +
            (parseFloat(style.lineHeight) || over.box.height) / 2,
        });
      }}
      onPointerLeave={() => !drop && !menu && hover(null)}
    >
      <div ref={host} />
      {handle && (
        <div className="handle" style={{ top: handle.top }}>
          <Tool
            Icon={Plus}
            label="Chèn bên dưới"
            click={() => {
              const v = view.current!;
              v.focus();
              v.dispatch(writeBelow(v.state, handle.pos, "/"));
            }}
          />
          <button
            type="button"
            className="grip"
            aria-label="Kéo để đổi chỗ, bấm để đổi kiểu"
            title="Kéo để đổi chỗ, bấm để đổi kiểu"
            onPointerDown={grab}
          >
            <GripVertical />
          </button>
        </div>
      )}
      {drop && <div className="dropLine" style={{ top: drop.top }} />}
      <button
        type="button"
        className="more"
        aria-label="Viết tiếp"
        onMouseDown={stay}
        onClick={() => {
          const v = view.current!,
            last = v.state.doc.lastChild!;
          v.focus();
          v.dispatch(
            writeBelow(v.state, v.state.doc.content.size - last.nodeSize),
          );
        }}
      >
        {more && "Viết tiếp, hoặc gõ “/” để chèn…"}
      </button>
      {menu &&
        offered.length > 0 &&
        createPortal(
          <div className="pop blocks" role="menu" ref={list} onMouseDown={stay}>
            <small>{menu.slash ? "Chèn" : "Đổi thành"}</small>
            {offered.map(([Icon, name, sign], n) => (
              <button
                key={name}
                type="button"
                role="menuitem"
                className={"option " + (n === chosen ? "hot" : "")}
                onClick={() => pick(n)}
              >
                <Icon />
                {name}
                <em>{sign}</em>
              </button>
            ))}
            {menu.block !== undefined && (
              <>
                <hr />
                <button
                  type="button"
                  role="menuitem"
                  className="option red"
                  onClick={() => {
                    const v = view.current!;
                    v.dispatch(removeBlock(v.state, menu.block!));
                    show(null);
                  }}
                >
                  <Trash2 />
                  Xóa dòng này
                </button>
              </>
            )}
          </div>,
          document.body,
        )}
      {phone &&
        writing &&
        createPortal(
          <div className="keys" role="toolbar" style={{ bottom: keyboard }}>
            <Tool
              Icon={Plus}
              label="Chèn"
              click={() => {
                const v = view.current!,
                  { from } = v.state.selection,
                  { left, top, bottom } = v.coordsAtPos(from);
                // As after "/", but there is nothing to take away again.
                show({
                  at: { left, top, bottom },
                  slash: { from, to: from, query: "" },
                });
                choose(0);
              }}
            />
            <Tool
              Icon={SquareCheck}
              label="Việc nhỏ có ô tick"
              click={() => run(either(todo))}
            />
            <Tool
              Icon={List}
              label="Danh sách"
              click={() => run(either(bullet))}
            />
            <Tool
              Icon={Heading}
              label="Đầu mục"
              click={() => run(either(heading))}
            />
            <Tool Icon={Bold} label="Chữ đậm" click={() => run(bold)} />
            <Tool
              Icon={ArrowUp}
              label="Chuyển lên"
              click={() => run(moveBy(-1))}
            />
            <Tool
              Icon={ArrowDown}
              label="Chuyển xuống"
              click={() => run(moveBy(1))}
            />
            <button
              type="button"
              className="hide"
              onMouseDown={stay}
              onClick={() => view.current!.dom.blur()}
            >
              Xong
            </button>
          </div>,
          document.body,
        )}
    </div>
  );
}
