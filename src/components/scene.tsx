/** A row of soft hills, 390 wide. */
function hills(y: number, height: number, seed: number) {
  const n = 7;
  let path = `M0 400V${y}`,
    last = y;
  for (let i = 1; i <= n; i++) {
    const x = (390 * i) / n,
      next =
        y +
        Math.sin(i * 1.9 + seed) * height +
        Math.cos(i * 0.8 + seed * 2) * height * 0.6,
      bend = (390 / n) * 0.55;
    path += `C${x - bend} ${last} ${x - 390 / n + bend} ${next} ${x} ${next}`;
    last = next;
  }
  return path + "V400Z";
}
const rows = [hills(240, 15, 1), hills(276, 13, 3.2), hills(320, 10, 5)];

/** The sky behind the start page. Its colors are in globals.css, by phase and theme. */
export function Scene() {
  return (
    <div className="scene" aria-hidden="true">
      <svg className="stars">
        {Array.from({ length: 90 }, (_, i) => (
          <circle
            key={i}
            cx={((i * 61.8) % 100) + "%"}
            cy={(i * i * 5.3) % 170}
            r={i % 5 ? 0.6 : 1.1}
            opacity={0.25 + (i % 4) * 0.17}
          />
        ))}
      </svg>
      <svg className="hills" viewBox="0 0 390 400" preserveAspectRatio="none">
        {rows.map((d) => (
          <path key={d} d={d} />
        ))}
      </svg>
    </div>
  );
}
