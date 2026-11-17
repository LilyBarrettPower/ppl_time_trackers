"use client";
// Client Components: buttons and forms that call the timer Server Actions
// and show a pending state while the server works.

import { Play, Square, Trash2 } from "lucide-react";
import { useActionState, useTransition } from "react";
import { discardTimer, startTimer, stopTimer } from "@/app/(app)/time/actions";
import { Button, type ButtonStyleProps } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { groupByClient, type JobOption } from "./job-options";

/** Stop & save. Shows a message if the timer couldn't be saved. */
export function StopTimerButton({
  size = "md",
}: Pick<ButtonStyleProps, "size">) {
  const [state, action, isPending] = useActionState(stopTimer, {});
  return (
    <form action={action} className="contents">
      <Button type="submit" size={size} disabled={isPending}>
        <Square className="size-3.5 fill-current" aria-hidden />
        {isPending ? "Saving…" : "Stop"}
      </Button>
      {state.message && (
        <p role="alert" className="basis-full text-sm text-danger">
          {state.message}
        </p>
      )}
    </form>
  );
}

export function DiscardTimerButton() {
  const [isPending, startTransition] = useTransition();
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={isPending}
      onClick={() => {
        if (confirm("Discard this timer without saving the time?")) {
          startTransition(() => discardTimer());
        }
      }}
    >
      <Trash2 className="size-4" aria-hidden />
      Discard
    </Button>
  );
}

/** Job picker + description + Start, for the Time page. */
export function StartTimerForm({ jobs }: { jobs: JobOption[] }) {
  const [state, action, isPending] = useActionState(startTimer, {});
  return (
    <form action={action} className="flex flex-col gap-2 sm:flex-row">
      <Select
        name="jobId"
        aria-label="Job"
        defaultValue=""
        required
        className="sm:w-72"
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
      <Input
        name="description"
        placeholder="What are you working on? (optional)"
        aria-label="Description"
        className="flex-1"
      />
      <Button type="submit" disabled={isPending}>
        <Play className="size-4 fill-current" aria-hidden />
        Start timer
      </Button>
      {state.errors?.jobId && (
        <p role="alert" className="text-sm text-danger">
          {state.errors.jobId}
        </p>
      )}
    </form>
  );
}

/** One-click "start a timer on this job", e.g. on a job's page. */
export function StartTimerButton({ jobId }: { jobId: string }) {
  const [, action, isPending] = useActionState(startTimer, {});
  return (
    <form action={action}>
      <input type="hidden" name="jobId" value={jobId} />
      <Button type="submit" variant="secondary" disabled={isPending}>
        <Play className="size-4" aria-hidden />
        {isPending ? "Starting…" : "Start timer"}
      </Button>
    </form>
  );
}
