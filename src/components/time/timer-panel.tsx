import { Timer } from "lucide-react";
import { Card } from "@/components/ui/card";
import { DiscardTimerButton } from "./discard-timer-button";
import { ElapsedTime } from "./elapsed-time";
import type { JobOption } from "./job-options";
import type { StoppableTimer } from "./stop-timer-dialog";
import { StartTimerForm, StopTimerButton } from "./timer-controls";

export interface RunningTimerView extends StoppableTimer {
  clientName: string;
}

/** Big timer card at the top of the Time page: start one, or the running one. */
export function TimerPanel({
  running,
  jobs,
}: {
  running: RunningTimerView | null;
  jobs: JobOption[];
}) {
  if (!running) {
    return (
      <Card className="p-4 sm:p-5">
        <p className="mb-3 flex items-center gap-2 text-sm font-medium">
          <Timer className="size-4 text-muted" aria-hidden />
          Timer
        </p>
        <StartTimerForm jobs={jobs} />
      </Card>
    );
  }

  return (
    <Card className="border-accent/40 bg-accent-subtle p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <span className="relative flex size-3" aria-hidden>
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent opacity-60" />
          <span className="relative inline-flex size-3 rounded-full bg-accent" />
        </span>
        <ElapsedTime
          startedAt={running.startedAt}
          className="text-2xl font-semibold"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{running.jobName}</p>
          <p className="truncate text-sm text-muted">
            {running.clientName}
            {running.description && ` · ${running.description}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DiscardTimerButton />
          <StopTimerButton timer={running} />
        </div>
      </div>
    </Card>
  );
}
