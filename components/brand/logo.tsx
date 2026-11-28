import { cn } from "@/lib/utils";

/** MATFLOW mark: a flowing "M" over a gold belt bar. */
export function LogoMark({ className, size = 32 }: { className?: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="mf-g" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop stopColor="#5E77FF" />
          <stop offset="1" stopColor="#1C32B8" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill="url(#mf-g)" />
      <path d="M8 21.5V10.5l8 6.5 8-6.5v11" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8 25.5h16" stroke="#F2B33D" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ className, size = 28, tone = "default" }: { className?: string; size?: number; tone?: "default" | "light" }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark size={size} />
      <span
        className={cn(
          "font-display text-[1.35em] leading-none font-bold tracking-[0.08em]",
          tone === "light" ? "text-white" : "text-fg",
        )}
      >
        MAT<span className="text-flow-500">FLOW</span>
      </span>
    </span>
  );
}
