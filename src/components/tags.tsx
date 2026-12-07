import type { Item } from "../lib/data";
import { vi } from "../lib/vi";

export const Stage = ({ status }: { status: string }) => (
  <span className={"tag stage " + status.replace(" ", "")}>{vi(status)}</span>
);
export const Priority = ({ level }: { level: Item["priority"] }) => (
  <span className={"tag " + level}>{vi(level)}</span>
);
export const Group = ({ name, shade }: { name: string; shade?: string }) => (
  <span
    className="tag shaded"
    style={{ "--own": shade } as React.CSSProperties}
  >
    # {name}
  </span>
);
/** A project in a list: its first letter on its color. */
export const Mark = ({ title, color }: { title: string; color: string }) => (
  <span className="letter" style={{ background: color }} aria-hidden="true">
    {title.trim().charAt(0).toUpperCase()}
  </span>
);
