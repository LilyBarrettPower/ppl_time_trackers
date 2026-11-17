import { cn } from "@/lib/cn";
import { formatDate, formatDuration } from "@/lib/format";
import type { ISODate, Minutes } from "@/types/domain";

export interface DayTotal {
  date: ISODate;
  /** e.g. "Mon" */
  label: string;
  minutes: Minutes;
}

/** A clean axis maximum in whole hours (at least 1h, and an even number above 4). */
function axisMaxMinutes(maxMinutes: number): number {
  const hours = Math.max(1, Math.ceil(maxMinutes / 60));
  return (hours > 4 && hours % 2 ? hours + 1 : hours) * 60;
}

/**
 * Column chart of hours per day for one week (a single series).
 *
 * Plain HTML/CSS, no chart library. Following the dataviz guidelines:
 * one validated colour (--chart-1), bars capped at 24px with 4px rounded
 * tops on a single baseline, no number printed on every bar, a hover/focus
 * tooltip per day (the whole column is the target, not just the thin
 * bar), text in text colours (never the bar colour), and a table view.
 */
export function WeekChart({
  days,
  today,
}: {
  days: DayTotal[];
  today: ISODate;
}) {
  const max = axisMaxMinutes(Math.max(0, ...days.map((d) => d.minutes)));

  return (
    <div>
      <div className="flex gap-2">
        {/* Recessive axis: just the top value and zero. */}
        <div className="flex h-40 flex-col justify-between py-0 text-right text-xs text-muted tabular-nums">
          <span className="-translate-y-1/2">{formatDuration(max)}</span>
          <span className="translate-y-1/2">0</span>
        </div>

        <ul
          className="relative grid h-40 flex-1 grid-cols-7 border-b border-border"
          aria-label="Hours per day"
        >
          {/* A single faint gridline at the top value. */}
          <li
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-border"
          />
          {days.map((day) => {
            const height = (day.minutes / max) * 100;
            return (
              <li key={day.date} className="relative flex h-full">
                {/* The whole column is the hover/focus target. */}
                <div
                  tabIndex={0}
                  aria-label={`${formatDate(day.date)}: ${formatDuration(day.minutes)}`}
                  className="group relative flex h-full w-full cursor-default items-end justify-center rounded-t-md outline-none hover:bg-subtle/60 focus-visible:bg-subtle focus-visible:ring-2 focus-visible:ring-accent"
                >
                  {day.minutes > 0 && (
                    <div
                      className="w-full max-w-6 rounded-t bg-chart-1 transition-[filter] group-hover:brightness-110 group-focus-visible:brightness-110"
                      style={{ height: `${height}%` }}
                    />
                  )}
                  {/* Tooltip: shown on hover or keyboard focus. */}
                  <div
                    role="tooltip"
                    className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded-md border border-border bg-surface px-2 py-1 text-xs whitespace-nowrap shadow-md group-hover:block group-focus-visible:block"
                  >
                    <span className="text-muted">{formatDate(day.date)}</span>
                    <span className="ml-2 font-medium tabular-nums">
                      {formatDuration(day.minutes)}
                    </span>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Day labels, aligned with the columns. */}
      <div className="flex gap-2">
        <div className="invisible text-xs" aria-hidden>
          {formatDuration(max)}
        </div>
        <ol
          className="grid flex-1 grid-cols-7 pt-1.5 text-center text-xs"
          aria-hidden
        >
          {days.map((day) => (
            <li
              key={day.date}
              className={cn(
                day.date === today
                  ? "font-semibold text-foreground"
                  : "text-muted",
              )}
            >
              {day.date === today ? "Today" : day.label}
            </li>
          ))}
        </ol>
      </div>

      {/* Table view: the same numbers without needing to hover. */}
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-muted hover:text-foreground">
          Show as table
        </summary>
        <table className="mt-2 w-full max-w-xs">
          <tbody>
            {days.map((day) => (
              <tr
                key={day.date}
                className="border-b border-border last:border-0"
              >
                <th
                  scope="row"
                  className="py-1 text-left font-normal text-muted"
                >
                  {formatDate(day.date)}
                </th>
                <td className="py-1 text-right tabular-nums">
                  {formatDuration(day.minutes)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
