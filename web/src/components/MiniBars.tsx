import { useState } from "react";

export interface Bar {
  label: string; // e.g. "6 Dec"
  value: number;
}

/**
 * A small single-series bar chart: one measure per chart (never two scales), thin bars with
 * rounded tops on a recessive baseline, a hover/focus readout, and a table for screen readers.
 */
export function MiniBars({ title, bars, format = (v) => v.toLocaleString("en-US"), height = 96 }: { title: string; bars: Bar[]; format?: (v: number) => string; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...bars.map((b) => b.value));
  const total = bars.reduce((a, b) => a + b.value, 0);
  const shown = hover != null ? bars[hover] : null;
  return (
    <figure className="min-w-0">
      <figcaption className="mb-2 flex items-baseline justify-between gap-2 text-sm">
        <span className="font-bold">{title}</span>
        <span className="tabular-nums text-muted" aria-live="polite">
          {shown ? `${shown.label}: ${format(shown.value)}` : `${format(total)} in ${bars.length} days`}
        </span>
      </figcaption>
      <div className="flex items-end gap-[2px] border-b border-line" style={{ height }} aria-hidden="true" onMouseLeave={() => setHover(null)}>
        {bars.map((b, i) => (
          <div
            key={b.label}
            className="group relative flex h-full flex-1 items-end"
            onMouseEnter={() => setHover(i)}
          >
            <div
              className={`w-full rounded-t-[4px] transition-colors ${hover === i ? "bg-accent" : "bg-accent/70"}`}
              style={{ height: b.value > 0 ? `max(3px, ${(b.value / max) * 100}%)` : 0 }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[0.7rem] text-muted" aria-hidden="true">
        <span>{bars[0]?.label}</span>
        <span>{bars[bars.length - 1]?.label}</span>
      </div>
      <table className="sr-only">
        <caption>{title}</caption>
        <tbody>
          {bars.map((b) => (
            <tr key={b.label}><th scope="row">{b.label}</th><td>{format(b.value)}</td></tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** The last `n` UTC days, oldest first, as day numbers and short labels. */
export function lastDays(n: number, now = Date.now()): { day: number; label: string; iso: string }[] {
  const today = Math.floor(now / 86_400_000);
  return Array.from({ length: n }, (_, i) => {
    const day = today - (n - 1 - i);
    const d = new Date(day * 86_400_000);
    return { day, iso: d.toISOString().slice(0, 10), label: d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }) };
  });
}
