import Link from "next/link";
import { Suspense } from "react";
import { repo } from "@/lib/data";
import { getCurrentMember } from "@/lib/session/current-member";
import { cn } from "@/lib/cn";
import { ElapsedTime } from "./elapsed-time";
import { StopTimerButton } from "./timer-controls";

/**
 * Shows your running timer on every page, so you can't forget it:
 *  - "sidebar": a card in the desktop sidebar
 *  - "bar":     a slim strip under the mobile top bar
 * Renders nothing when no timer is running.
 */
async function TimerIndicatorInner({
  variant,
}: {
  variant: "sidebar" | "bar";
}) {
  const member = await getCurrentMember();
  const timer = await repo.timers.get(member.organisationId, member.id);
  if (!timer) return null;
  const job = await repo.jobs.get(member.organisationId, timer.jobId);
  const jobName = job?.name ?? "Unknown job";

  return (
    <div
      className={cn(
        "flex items-center gap-3 bg-accent-subtle",
        variant === "sidebar"
          ? "mb-3 rounded-lg border border-accent/40 p-3"
          : "sticky top-14 z-30 border-b border-accent/30 px-4 py-2 lg:hidden",
      )}
    >
      <span className="relative flex size-2.5 shrink-0" aria-hidden>
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent opacity-60" />
        <span className="relative inline-flex size-2.5 rounded-full bg-accent" />
      </span>
      <Link href="/time" className="min-w-0 flex-1">
        <ElapsedTime
          startedAt={timer.startedAt}
          className="block text-sm font-semibold"
        />
        <span className="block truncate text-xs text-muted">{jobName}</span>
      </Link>
      <div className="flex shrink-0 flex-wrap justify-end">
        <StopTimerButton
          size="sm"
          timer={{
            startedAt: timer.startedAt,
            description: timer.description,
            jobName,
          }}
        />
      </div>
    </div>
  );
}

export function TimerIndicator({ variant }: { variant: "sidebar" | "bar" }) {
  // Reads the "Viewing as" cookie, so it streams in; nothing shows meanwhile.
  return (
    <Suspense fallback={null}>
      <TimerIndicatorInner variant={variant} />
    </Suspense>
  );
}
