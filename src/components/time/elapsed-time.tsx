"use client";
// Client Component: ticks every second in the browser.

import { useEffect, useState } from "react";

function format(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${h}:${pad(m)}:${pad(s)}`;
}

/**
 * "1:02:33" counting up from a start time. Only the start time is stored;
 * the browser works out the rest, so the timer is right on any device.
 */
export function ElapsedTime({
  startedAt,
  className,
}: {
  startedAt: string;
  className?: string;
}) {
  const start = new Date(startedAt).getTime();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id); // stop ticking when removed from the page
  }, []);

  return (
    // The server and browser render this a moment apart, so the seconds
    // can differ. suppressHydrationWarning tells React that's expected.
    <time
      suppressHydrationWarning
      dateTime={startedAt}
      className={`tabular-nums ${className ?? ""}`}
    >
      {format(now - start)}
    </time>
  );
}
