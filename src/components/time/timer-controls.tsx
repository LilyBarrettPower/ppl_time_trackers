"use client";
// Client Components: buttons and forms that call the timer Server Actions
// and show a pending state while the server works.

import { Play, Square } from "lucide-react";
import { useActionState, useState } from "react";
import { startTimer } from "@/app/(app)/time/actions";
import { Button, type ButtonStyleProps } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { groupByClient, type JobOption } from "./job-options";
import { StopTimerDialog, type StoppableTimer } from "./stop-timer-dialog";

/** Stop: opens a box to describe the work, which then saves the time. */
export function StopTimerButton({
  timer,
  size = "md",
}: { timer: StoppableTimer } & Pick<ButtonStyleProps, "size">) {
  // When Stop was pressed; null while the box is closed.
  const [stoppedAt, setStoppedAt] = useState<number | null>(null);
  return (
    <>
      <Button size={size} onClick={() => setStoppedAt(Date.now())}>
        <Square className="size-3.5 fill-current" aria-hidden />
        {size === "sm" ? "Stop" : "Stop timer"}
      </Button>
      {stoppedAt !== null && (
        <StopTimerDialog
          timer={timer}
          stoppedAt={stoppedAt}
          onClose={() => setStoppedAt(null)}
        />
      )}
    </>
  );
}

/** Job picker + Start, for the Time page. */
export function StartTimerForm({ jobs }: { jobs: JobOption[] }) {
  const [state, action, isPending] = useActionState(startTimer, {});
  return (
    <form action={action} className="flex flex-col gap-2 sm:flex-row">
      <Select
        name="jobId"
        aria-label="Job"
        defaultValue=""
        required
        className="sm:max-w-md"
        aria-invalid={state.errors?.jobId ? true : undefined}
      >
        <option value="" disabled>
          Choose a job…
        </option>
        {groupByClient(jobs).map(([client, options]) => (
          <optgroup key={client} label={client}>
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </optgroup>
        ))}
      </Select>
      <Button type="submit" disabled={isPending}>
        <Play className="size-4 fill-current" aria-hidden />
        Start timer
      </Button>
      {(state.errors?.jobId ?? state.message) && (
        <p role="alert" className="text-sm text-danger">
          {state.errors?.jobId ?? state.message}
        </p>
      )}
    </form>
  );
}

/**
 * One-click "start a timer on this job", e.g. on a job's page. If a timer
 * is running on another job, it first asks what you worked on there.
 */
export function StartTimerButton({
  jobId,
  jobName,
  running,
}: {
  jobId: string;
  jobName: string;
  /** Your timer on another job, if there is one. */
  running: StoppableTimer | null;
}) {
  const [state, action, isPending] = useActionState(startTimer, {});
  // When the switch was made, and from which timer; null while closed.
  const [switching, setSwitching] = useState<{
    from: StoppableTimer;
    at: number;
  } | null>(null);

  return (
    <>
      <form
        action={action}
        onSubmit={(e) => {
          if (!running) return;
          e.preventDefault();
          setSwitching({ from: running, at: Date.now() });
        }}
      >
        <input type="hidden" name="jobId" value={jobId} />
        <Button type="submit" variant="secondary" disabled={isPending}>
          <Play className="size-4" aria-hidden />
          {isPending ? "Starting…" : "Start timer"}
        </Button>
      </form>
      {switching && (
        <StopTimerDialog
          timer={switching.from}
          stoppedAt={switching.at}
          next={{ jobId, jobName }}
          onClose={() => setSwitching(null)}
        />
      )}
      {/* "Already running" only matters while that other timer is. */}
      {(state.errors?.jobId ?? (running && state.message)) && (
        <p role="alert" className="basis-full text-sm text-danger">
          {state.errors?.jobId ?? state.message}
        </p>
      )}
    </>
  );
}
