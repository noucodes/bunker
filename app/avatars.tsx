// Hand-drawn mascot set. Cream shapes, ink features, 40x40 grid.
const C = "var(--color-cream)";
const I = "var(--color-ink)";
const eye = { stroke: I, strokeWidth: 2, strokeLinecap: "round" as const, fill: "none" };

const ART: Record<string, React.ReactNode> = {
  bunny: (
    <>
      <path d="M12 4l5 2-1 11h-5zM28 4l-5 2 1 11h5z" fill={C} />
      <rect x="7" y="14" width="26" height="20" rx="6" fill={C} />
      <path d="M13 22l4 4M17 22l-4 4M23 25q3-4 6 0" {...eye} />
    </>
  ),
  cat: (
    <>
      <path d="M7 10l8 5h10l8-5v14a13 11 0 0 1-26 0z" fill={C} />
      <circle cx="15" cy="23" r="2.4" fill={I} />
      <circle cx="25" cy="23" r="2.4" fill={I} />
      <path d="M18 28q2 2 4 0" {...eye} />
    </>
  ),
  ghost: (
    <>
      <path d="M8 36V18a12 12 0 0 1 24 0v18l-4-3-4 3-4-3-4 3-4-3z" fill={C} />
      <path d="M14 20h4M22 20h4" {...eye} />
    </>
  ),
  bear: (
    <>
      <circle cx="11" cy="12" r="5" fill={C} />
      <circle cx="29" cy="12" r="5" fill={C} />
      <circle cx="20" cy="22" r="13" fill={C} />
      <circle cx="15" cy="20" r="1.8" fill={I} />
      <circle cx="25" cy="20" r="1.8" fill={I} />
      <ellipse cx="20" cy="27" rx="3" ry="2" fill={I} />
    </>
  ),
  frog: (
    <>
      <circle cx="13" cy="14" r="6" fill={C} />
      <circle cx="27" cy="14" r="6" fill={C} />
      <ellipse cx="20" cy="25" rx="15" ry="10" fill={C} />
      <path d="M11 14h4M25 14h4M14 28q6 4 12 0" {...eye} />
    </>
  ),
  rice: (
    <>
      <path d="M20 5c5 0 15 18 15 25a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5C5 23 15 5 20 5z" fill={C} />
      <rect x="13" y="26" width="14" height="9" fill={I} />
      <path d="M16 19v2M24 19v2" {...eye} />
    </>
  ),
};

export function Avatar({ kind, size = 40, online }: { kind: string; size?: number; online?: boolean }) {
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      <svg
        viewBox="0 0 40 40"
        width={size}
        height={size}
        aria-hidden
        className="rounded-[28%] border-[1.5px] border-cream/70 bg-ink p-[12%]"
      >
        {ART[kind] ?? ART.bunny}
      </svg>
      {online && (
        <span className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-ink bg-emerald-500" />
      )}
    </span>
  );
}

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden>
      {ART.bunny}
    </svg>
  );
}
