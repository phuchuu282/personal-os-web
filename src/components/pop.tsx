import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Plus, Search } from "lucide-react";
import { PHONE, useMedia } from "../lib/media";
import { usePop } from "../lib/pops";
import { fold } from "../lib/vi";

/** A small window: below what was pressed, and from below on a phone. */
export function Pop({
  title,
  at,
  close,
  children,
}: {
  title: string;
  at: HTMLElement;
  close: () => void;
  children: React.ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null),
    phone = useMedia(PHONE);
  usePop(close);
  useLayoutEffect(() => {
    const el = box.current!;
    if (phone) return void (el.style.cssText = "");
    const a = at.getBoundingClientRect(),
      fit = (n: number, max: number) => Math.max(8, Math.min(n, max - 8)),
      below = a.bottom + 4 + el.offsetHeight < innerHeight - 8;
    el.style.left = fit(a.left, innerWidth - el.offsetWidth) + "px";
    el.style.top =
      fit(
        below ? a.bottom + 4 : a.top - 4 - el.offsetHeight,
        innerHeight - el.offsetHeight,
      ) + "px";
  }, [at, phone]);
  useEffect(() => {
    const el = box.current!;
    // On a phone the keyboard would cover the choices.
    (
      (phone ? null : el.querySelector<HTMLElement>("input")) ??
      el.querySelector<HTMLElement>("[aria-checked=true]") ??
      el
    ).focus({ preventScroll: true });
    return () => at.focus({ preventScroll: true });
  }, [at, phone]);
  return createPortal(
    <div
      className="popLayer"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        ref={box}
        className="pop"
        role="dialog"
        aria-label={title}
        tabIndex={-1}
        onKeyDown={(e) => {
          if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
          e.preventDefault();
          const all = [
              ...box.current!.querySelectorAll<HTMLElement>("input, .option"),
            ],
            n = all.indexOf(document.activeElement as HTMLElement);
          all.at((n + (e.key === "ArrowDown" ? 1 : -1)) % all.length)?.focus();
        }}
      >
        <h4>{title}</h4>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export interface Option {
  value: string;
  /** For the search; also what is shown, unless there is something else to show. */
  name: string;
  show?: React.ReactNode;
}

/** One of several values. With `create` one can also type a new one. */
export function Choice({
  label,
  value,
  options,
  choose,
  create,
  hint,
  search,
  extra,
  children,
}: {
  label: string;
  value: string;
  options: Option[];
  choose: (value: string) => void;
  create?: (name: string) => void;
  hint?: string;
  /** The field to type in. */
  search?: React.Ref<HTMLInputElement>;
  /** More to do, below the options. */
  extra?: (close: () => void) => React.ReactNode;
  /** What stands there while it is closed. */
  children: React.ReactNode;
}) {
  const [at, open] = useState<HTMLElement | null>(null),
    [q, query] = useState(""),
    name = q.trim(),
    found = options.filter((o) => fold(o.name).includes(fold(name))),
    fresh = name && !options.some((o) => fold(o.name) === fold(name)),
    close = () => {
      open(null);
      query("");
    },
    take = (value: string) => {
      close();
      choose(value);
    },
    make = () => {
      close();
      create!(name);
    };
  return (
    <>
      <button
        type="button"
        className={"value " + (at ? "on" : "")}
        aria-haspopup="dialog"
        aria-expanded={!!at}
        aria-label={label + ": " + options.find((o) => o.value === value)?.name}
        onClick={(e) => open(e.currentTarget)}
      >
        {children}
      </button>
      {at && (
        <Pop title={label} {...{ at, close }}>
          {create && (
            <form
              className="find"
              onSubmit={(e) => {
                e.preventDefault();
                if (name && found.length) take(found[0].value);
                else if (fresh) make();
              }}
            >
              <Search />
              <input
                ref={search}
                aria-label={hint}
                placeholder={hint}
                maxLength={60}
                value={q}
                onChange={(e) => query(e.target.value)}
              />
            </form>
          )}
          <div className="options">
            {found.map((o) => (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={o.value === value}
                className="option"
                onClick={() => take(o.value)}
              >
                {o.show ?? o.name}
                {o.value === value && <Check className="mark" />}
              </button>
            ))}
          </div>
          {create && fresh && (
            <button type="button" className="option" onClick={make}>
              <Plus />
              <span>Tạo “{name}”</span>
            </button>
          )}
          {!name && extra?.(close)}
        </Pop>
      )}
    </>
  );
}
