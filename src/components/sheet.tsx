import { createContext, useContext, useEffect, useRef } from "react";
import { X } from "lucide-react";
import { PHONE } from "../lib/media";

const Leave = createContext(() => {});
/** Closes the sheet around it, the way a sheet goes. */
export function CloseSheet({
  className,
  children,
}: {
  className: string;
  children: React.ReactNode;
}) {
  return (
    <button
      className={className}
      aria-label="Đóng"
      title="Đóng"
      onClick={useContext(Leave)}
    >
      {children}
    </button>
  );
}

/**
 * What opens beside the page on a wide screen and from below on a phone. There it follows
 * the finger: pulling the top down closes it.
 */
export function Sheet({
  title,
  className,
  action,
  bar,
  close,
  children,
}: {
  title: string;
  className: string;
  action?: React.ReactNode;
  /** In place of the title with a button on each side. */
  bar?: React.ReactNode;
  close: () => void;
  children: React.ReactNode;
}) {
  const sheet = useRef<HTMLElement>(null),
    pull = useRef<{ y: number; at: number; moved: boolean } | null>(null),
    timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function settle(gone: boolean) {
    const el = sheet.current!;
    pull.current = null;
    clearTimeout(timer.current);
    el.style.transition = "transform 0.28s cubic-bezier(0.32, 0.72, 0, 1)";
    el.style.transform = gone ? "translateY(105%)" : "";
    timer.current = setTimeout(
      () => (gone ? close() : (el.style.transition = "")),
      gone ? 210 : 280,
    );
  }
  const leave = () => (matchMedia(PHONE).matches ? settle(true) : close());

  return (
    <>
      <button className="shade" aria-label={"Đóng " + title} onClick={leave} />
      <section
        ref={sheet}
        className={"sheet glass " + className}
        aria-label={title}
      >
        <header
          onPointerDown={(e) => {
            // Only where it comes from below.
            if (!matchMedia(PHONE).matches || !e.isPrimary) return;
            pull.current = { y: e.clientY, at: e.timeStamp, moved: false };
          }}
          onPointerMove={(e) => {
            const p = pull.current;
            if (!p) return;
            const y = e.clientY - p.y;
            if (!p.moved) {
              if (Math.abs(y) < 6) return;
              p.moved = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              sheet.current!.style.transition = "";
            }
            // Upwards it only gives a little.
            sheet.current!.style.transform = `translateY(${y > 0 ? y : y / 8}px)`;
          }}
          onPointerUp={(e) => {
            const p = pull.current;
            if (!p?.moved) return void (pull.current = null);
            const y = e.clientY - p.y,
              speed = y / Math.max(1, e.timeStamp - p.at);
            settle(y > 130 || (y > 30 && speed > 0.6));
          }}
          onPointerCancel={() => pull.current && settle(false)}
        >
          <Leave value={leave}>
            {bar ?? (
              <>
                <CloseSheet className="round glass">
                  <X />
                </CloseSheet>
                <strong>{title}</strong>
                {action ?? <span className="round nothing" />}
              </>
            )}
          </Leave>
        </header>
        {children}
      </section>
    </>
  );
}
