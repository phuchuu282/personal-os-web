export default function Landscape() {
  return (
    <svg
      aria-hidden="true"
      className="land"
      viewBox="0 0 480 160"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#272443" />
          <stop offset=".59" stopColor="#8875c5" />
          <stop offset="1" stopColor="#f0ac98" />
        </linearGradient>
        <linearGradient id="fade">
          <stop stopColor="var(--brief)" />
          <stop offset=".66" stopColor="var(--brief)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path fill="url(#sky)" d="M0 0H480V160H0z" />
      {Array.from({ length: 55 }, (_, i) => (
        <circle
          key={i}
          cx={(i * 137) % 480}
          cy={(i * i * 7) % 84}
          r={i % 4 === 0 ? 1 : 0.55}
          fill="#eee1ff"
          opacity=".7"
        />
      ))}
      <circle cx="341" cy="76" r="26" fill="#ffdfc7" />
      <path
        fill="#7667ad"
        d="M0 110L171 87 205 94 250 70 277 88 298 83 332 101 375 79 393 82 440 49 480 64V160H0Z"
      />
      <path
        fill="#504788"
        d="M0 120L180 92 223 104 262 90 311 114 356 99 392 92 427 74 480 89V160H0Z"
      />
      <path
        fill="#373261"
        d="M0 96L160 83 242 116 295 126 344 116 402 98 436 101 480 78V160H0Z"
      />
      <path
        fill="#201f3b"
        d="M0 112L157 99 211 121 270 136 317 142 384 120 422 114 480 94V160H0Z"
      />
      <path fill="url(#fade)" d="M0 0H480V160H0z" />
    </svg>
  );
}
