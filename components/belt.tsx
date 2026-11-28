import { cn } from "@/lib/utils";

export interface BeltLike {
  name: string;
  color_primary: string;
  color_secondary?: string | null;
  bar_color?: string | null;
}

/**
 * Visual belt: main colour (optionally split with a secondary colour, as in
 * kids' belts), a bar near the tip and white stripes for degrees.
 */
export function Belt({
  rank,
  degree = 0,
  maxDegrees = 4,
  size = "md",
  tone = "light",
  className,
}: {
  rank: BeltLike;
  degree?: number;
  maxDegrees?: number;
  size?: "sm" | "md" | "lg";
  /** "dark" adds a light outline so black belts stay visible on dark screens (Arena). */
  tone?: "light" | "dark";
  className?: string;
}) {
  const h = size === "sm" ? 10 : size === "lg" ? 22 : 14;
  const w = size === "sm" ? 64 : size === "lg" ? 180 : 110;
  const bar = rank.bar_color ?? null;
  const stripes = Math.max(0, Math.min(degree, Math.max(maxDegrees, degree)));
  const background = rank.color_secondary
    ? `linear-gradient(180deg, ${rank.color_primary} 0 33%, ${rank.color_secondary} 33% 67%, ${rank.color_primary} 67% 100%)`
    : rank.color_primary;

  return (
    <span
      role="img"
      aria-label={`${rank.name}${degree ? `, ${degree}º grau` : ""}`}
      className={cn("relative inline-flex shrink-0 overflow-hidden rounded-[3px] ring-1", tone === "dark" ? "ring-white/30" : "ring-black/15", className)}
      style={{ width: w, height: h, background }}
    >
      {bar && (
        <span className="absolute inset-y-0 flex items-center justify-evenly" style={{ right: w * 0.08, width: w * 0.26, background: bar }}>
          {Array.from({ length: stripes }).map((_, i) => (
            <span key={i} className="h-full bg-white" style={{ width: Math.max(2, h * 0.22) }} />
          ))}
        </span>
      )}
      {!bar && stripes > 0 && (
        <span className="absolute inset-y-0 flex items-center gap-[3px]" style={{ right: w * 0.1 }}>
          {Array.from({ length: stripes }).map((_, i) => (
            <span key={i} className="h-full bg-white/90 ring-1 ring-black/10" style={{ width: Math.max(2, h * 0.22) }} />
          ))}
        </span>
      )}
    </span>
  );
}

export function degreeLabel(degree: number) {
  return degree > 0 ? `${degree}º grau` : "Sem grau";
}
