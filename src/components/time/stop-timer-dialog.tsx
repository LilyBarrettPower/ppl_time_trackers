"use client";
// Client Component: the form shown after you stop the timer.

import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { startTimer, stopTimer } from "@/app/(app)/time/actions";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Checkbox, Field, Textarea } from "@/components/ui/form";
import { FormAlert } from "@/components/ui/form-alert";
import { timerMinutes } from "@/lib/domain/dates";
import { formatDuration } from "@/lib/format";
import type { FormState } from "@/lib/validation/form-state";
import { DiscardTimerButton } from "./discard-timer-button";

/** What the dialog needs to know about the running timer. */
export interface StoppableTimer {
  startedAt: string;
  description: string;
  jobName: string;
}

/**
 * "What did you work on?", shown when you press Stop.
 *
 * The time is frozen at the moment you pressed Stop, so typing doesn't add
 * to it. Nothing is saved until you confirm: the timer stays on the server,
 * so closing the box (or the browser) can't lose the time.
 *
 * Also shown when you start a timer on another job (`next`): saving then
 * starts that job's timer.
 */
export function StopTimerDialog({
  timer,
  stoppedAt,
  next,
  onClose,
}: {
  timer: StoppableTimer;
  /** When Stop was pressed (milliseconds, this device's clock). */
  stoppedAt: number;
  /** The job being switched to, if any. */
  next?: { jobId: string; jobName: string };
  onClose: () => void;
}) {
  const router = useRouter();

  async function save(previous: FormState, formData: FormData) {
    // Send "how long ago" rather than a time of day, so it's still right
    // if this device's clock is wrong.
    formData.set("stoppedMsAgo", String(Date.now() - stoppedAt));
    const result = await stopTimer(previous, formData);
    if (result.success) onClose();
    return result;
  }
  const [state, action, isPending] = useActionState<FormState, FormData>(
    save,
    {},
  );

  const minutes = timerMinutes(new Date(timer.startedAt), new Date(stoppedAt));

  return (
    <Dialog
      title="What did you work on?"
      onClose={() => {
        onClose();
        // The timer may have been stopped on another device: catch up.
        if (state.message) router.refresh();
      }}
    >
      <p className="mt-1 text-sm text-muted">
        {timer.jobName} ·{" "}
        <span className="font-medium text-foreground tabular-nums">
          {formatDuration(minutes)}
        </span>
      </p>
      {next && (
        <p className="mt-1 text-sm text-muted">
          Next, the timer starts on{" "}
          <span className="font-medium text-foreground">{next.jobName}</span>.
        </p>
      )}

      <form action={action} className="mt-4 space-y-4">
        <input type="hidden" name="startedAt" value={timer.startedAt} />
        {next && <input type="hidden" name="startJobId" value={next.jobId} />}
        {state.message && <FormAlert tone="error">{state.message}</FormAlert>}
        <Field label="Description (optional)" error={state.errors?.description}>
          {(props) => (
            <Textarea
              name="description"
              rows={4}
              maxLength={1000}
              placeholder="e.g. Fixed the login page, call with the client"
              defaultValue={state.values?.description ?? timer.description}
              {...props}
            />
          )}
        </Field>
        <Checkbox
          name="billable"
          defaultChecked={state.values ? state.values.billable === "on" : true}
          label="Billable"
          description="Untick for internal work you won't charge for."
        />
        <Button type="submit" className="w-full" disabled={isPending}>
          {isPending
            ? "Saving…"
            : next
              ? "Save and start next timer"
              : "Save time"}
        </Button>
      </form>

      <div className="mt-2 flex flex-wrap justify-between gap-2">
        <Button
          variant="ghost"
          size="sm"
          disabled={isPending}
          onClick={(e) => e.currentTarget.closest("dialog")?.close()}
        >
          {next ? "Keep current timer" : "Keep timer running"}
        </Button>
        <DiscardTimerButton
          disabled={isPending}
          onDiscarded={async () => {
            if (next) {
              const formData = new FormData();
              formData.set("jobId", next.jobId);
              await startTimer({}, formData);
            }
            onClose();
          }}
        />
      </div>
    </Dialog>
  );
}
