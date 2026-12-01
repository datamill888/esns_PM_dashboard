import type { ReactNode } from "react";
import { cn } from "@/lib/format";

/**
 * A dashboard block. Titles are centred with the brand accent underline, as the
 * original Incorta dashboard centred and underlined its captions.
 */
export function Card({
  title,
  right,
  left,
  children,
  className,
  bodyClassName,
}: {
  title?: ReactNode;
  /** Small note on the right of the title row (e.g. "by cost type"). */
  right?: ReactNode;
  /** Controls on the left of the title row. */
  left?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn("rise overflow-hidden rounded-xl border border-line bg-panel shadow-[var(--shadow-card)]", className)}>
      {(title || right || left) && (
        <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 pt-3 pb-2.5">
          <div className="min-w-0 text-[11.5px] text-sub">{left}</div>
          <h2 className="block-title text-center">{title}</h2>
          <div className="flex min-w-0 justify-end text-right text-[11.5px] text-sub">{right}</div>
        </header>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

const toneBar = {
  bl: "bg-bl",
  fc: "bg-fc",
  ev: "bg-ev",
  ac: "bg-ac",
  brand: "bg-brand",
  neutral: "bg-line",
} as const;
const toneText = {
  bl: "text-bl",
  fc: "text-fc",
  ev: "text-ev",
  ac: "text-ac",
  brand: "text-brand",
  neutral: "text-navy",
} as const;

export type Tone = keyof typeof toneBar;

export function Stat({
  label,
  value,
  sub,
  tone = "neutral",
  valueClass,
  icon,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: Tone;
  valueClass?: string;
  icon?: ReactNode;
}) {
  return (
    <div className="rise relative min-w-[170px] flex-1 overflow-hidden rounded-xl border border-line bg-panel px-4 pt-3.5 pb-3 shadow-[var(--shadow-card)]">
      <span className={cn("absolute inset-x-0 top-0 h-[3px]", toneBar[tone])} />
      <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-sub">
        {icon}
        {label}
      </div>
      <div className={cn("num mt-1.5 text-[22px] leading-tight font-bold", valueClass ?? toneText[tone])}>{value}</div>
      {sub && <div className="mt-1 text-[11.5px] text-sub">{sub}</div>}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="px-4 py-10 text-center text-sm text-sub">{children}</div>;
}

export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const msg = error instanceof Error ? error.message : String(error);
  return (
    <div className="flex items-start gap-4 rounded-xl border border-bad/30 bg-bad/5 px-4 py-3 text-sm text-bad">
      <div className="flex-1">Couldn&apos;t load this data: {msg}</div>
      {onRetry && (
        <button type="button" onClick={onRetry} className="shrink-0 rounded-md border border-bad/40 bg-panel px-3 py-1 text-[12px] font-medium text-ink hover:bg-canvas">
          Try again
        </button>
      )}
    </div>
  );
}

/** Branded loading state: the logo swoosh over skeleton rows. */
export function Loading({ rows = 4, label = "Loading from Incorta…" }: { rows?: number; label?: string }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <div className="flex items-center justify-center gap-3 py-3 text-[12.5px] text-sub">
        <img src="/brand/esns-mark.png" alt="" className="h-5 w-auto animate-pulse" />
        {label}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="skeleton h-[86px]" />
        ))}
      </div>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton h-[140px]" />
      ))}
    </div>
  );
}

/** Signed value colored good/bad. `goodWhenPositive` flips the sense. */
export function Delta({ value, children, goodWhenPositive = true }: { value: number; children: ReactNode; goodWhenPositive?: boolean }) {
  const good = goodWhenPositive ? value >= 0 : value <= 0;
  return <span className={cn("num", value === 0 ? "text-sub" : good ? "text-good" : "text-bad")}>{children}</span>;
}
