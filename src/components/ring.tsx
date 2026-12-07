/** How much is done, from 0 to 1. */
export function Ring({
  part,
  size,
  width,
  children,
}: {
  part: number;
  size: number;
  width: number;
  children?: React.ReactNode;
}) {
  const r = (size - width) / 2,
    all = 2 * Math.PI * r,
    circle = {
      cx: size / 2,
      cy: size / 2,
      r,
      fill: "none",
      stroke: "currentColor",
      strokeWidth: width,
    };
  return (
    <span className="meter" style={{ width: size, height: size }}>
      <svg style={{ width: size, height: size }} aria-hidden="true">
        <circle {...circle} opacity={0.22} />
        {part > 0 && (
          <circle
            {...circle}
            strokeLinecap="round"
            strokeDasharray={`${all * part} ${all}`}
          />
        )}
      </svg>
      {children}
    </span>
  );
}
