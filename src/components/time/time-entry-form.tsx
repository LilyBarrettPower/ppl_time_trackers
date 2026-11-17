"use client";
// Client Component: the duration/start-end toggle and the live price
// preview react as you type.

import { CircleAlert } from "lucide-react";
import { useActionState, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Checkbox,
  Field,
  Input,
  MoneyInput,
  Select,
  Textarea,
} from "@/components/ui/form";
import { cn } from "@/lib/cn";
import { calculateEntryAmount } from "@/lib/domain/billing";
import { centsToInputValue, parseMoney } from "@/lib/domain/money";
import {
  minutesBetween,
  parseDuration,
  parseTimeOfDay,
} from "@/lib/domain/time";
import { formatDuration, formatMoney, formatRate } from "@/lib/format";
import type { FormState } from "@/lib/validation/form-state";
import type { Member, TimeEntry } from "@/types/domain";
import { groupByClient, type JobOption } from "./job-options";

type Mode = "duration" | "range";

/** 135 → "2:15", for pre-filling the duration field. */
function minutesToHMM(minutes: number) {
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

export function TimeEntryForm({
  action,
  entry,
  jobs,
  members,
  defaultMemberId,
  defaultJobId,
  today,
  hoursPerDay,
  returnTo,
  submitLabel,
  cancelHref,
}: {
  action: (previous: FormState, formData: FormData) => Promise<FormState>;
  /** The entry being edited; omit when creating. */
  entry?: TimeEntry;
  jobs: JobOption[];
  members: Pick<Member, "id" | "name">[];
  defaultMemberId: string;
  defaultJobId?: string;
  /** Today in the business's time zone (YYYY-MM-DD). */
  today: string;
  hoursPerDay: number;
  /** Where to go after saving. */
  returnTo: string;
  submitLabel: string;
  cancelHref: string;
}) {
  const [state, formAction, isPending] = useActionState(action, {});
  const v = state.values;
  const value = (name: string, saved: string) => v?.[name] ?? saved;
  const error = (name: string) => state.errors?.[name];

  // Starting values: what was just submitted (after an error), else the
  // saved entry, else sensible defaults.
  const initial = {
    jobId: value("jobId", entry?.jobId ?? defaultJobId ?? ""),
    mode: (v
      ? v.startTime !== undefined
        ? "range"
        : "duration"
      : entry?.startTime
        ? "range"
        : "duration") as Mode,
    duration: value(
      "duration",
      entry && !entry.startTime ? minutesToHMM(entry.durationMinutes) : "",
    ),
    startTime: value("startTime", entry?.startTime ?? ""),
    endTime: value("endTime", entry?.endTime ?? ""),
    rate: value(
      "rateOverrideCents",
      centsToInputValue(entry?.rateCents ?? null),
    ),
    billable: v ? v.billable === "on" : (entry?.billable ?? true),
  };

  // Uncontrolled inputs mirrored into state, so the preview can react.
  const [jobId, setJobId] = useState(initial.jobId);
  const [mode, setMode] = useState<Mode>(initial.mode);
  const [duration, setDuration] = useState(initial.duration);
  const [startTime, setStartTime] = useState(initial.startTime);
  const [endTime, setEndTime] = useState(initial.endTime);
  const [rate, setRate] = useState(initial.rate);
  const [billable, setBillable] = useState(initial.billable);

  const job = jobs.find((j) => j.id === jobId);

  // ─── Live preview, using the same functions the server uses ───
  const minutes =
    mode === "duration"
      ? parseDuration(duration)
      : parseTimeOfDay(startTime) !== null && parseTimeOfDay(endTime) !== null
        ? minutesBetween(startTime, endTime)
        : null;
  const rateCents = parseMoney(rate) ?? job?.rateCents ?? null;

  let preview: string | null = null;
  if (job && minutes) {
    if (job.billingType === "fixed") {
      preview = `${formatDuration(minutes)} on a fixed-price job (tracked, not billed by time)`;
    } else if (!billable) {
      preview = `${formatDuration(minutes)} · not billable`;
    } else if (rateCents === null) {
      preview = `${formatDuration(minutes)} · no rate set for this job`;
    } else {
      const amount = calculateEntryAmount({
        durationMinutes: minutes,
        billable,
        billingType: job.billingType,
        rateCents,
        hoursPerDay: job.billingType === "day" ? hoursPerDay : null,
      });
      preview = `${formatDuration(minutes)} × ${formatRate(rateCents, job.billingType, job.currency)} = ${formatMoney(amount, job.currency)} excl. GST`;
    }
  }

  const hasErrors =
    state.message || (state.errors && Object.keys(state.errors).length > 0);

  return (
    <form action={formAction} className="space-y-6" noValidate>
      <input type="hidden" name="returnTo" value={returnTo} />

      {hasErrors && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-lg border border-danger/30 bg-danger-subtle px-4 py-3 text-sm text-danger"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {state.message ?? "Please fix the highlighted fields."}
        </div>
      )}

      <Card>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Job" error={error("jobId")} className="sm:col-span-2">
            {(props) => (
              <Select
                name="jobId"
                defaultValue={initial.jobId}
                onChange={(e) => setJobId(e.target.value)}
                {...props}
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
            )}
          </Field>

          <Field label="Date" error={error("date")}>
            {(props) => (
              <Input
                name="date"
                type="date"
                defaultValue={value("date", entry?.date ?? today)}
                {...props}
              />
            )}
          </Field>
          <Field label="Team member" error={error("memberId")}>
            {(props) => (
              <Select
                name="memberId"
                defaultValue={value(
                  "memberId",
                  entry?.memberId ?? defaultMemberId,
                )}
                {...props}
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>

          {/* Two ways to enter time. The inactive one is disabled, and
              browsers don't submit disabled fields, so the server only
              ever receives the one you're using. */}
          <div className="sm:col-span-2">
            <div
              role="group"
              aria-label="How to enter time"
              className="mb-3 inline-flex rounded-lg bg-subtle p-1"
            >
              {(
                [
                  ["duration", "Duration"],
                  ["range", "Start & end"],
                ] as const
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={mode === m}
                  onClick={() => setMode(m)}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-sm font-medium",
                    mode === m
                      ? "bg-surface shadow-sm"
                      : "text-muted hover:text-foreground",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            <fieldset
              disabled={mode !== "duration"}
              hidden={mode !== "duration"}
            >
              <Field
                label="Duration"
                error={error("duration")}
                hint="e.g. 1.5, 1:30 or 1h 30m"
                className="sm:max-w-xs"
              >
                {(props) => (
                  <Input
                    name="duration"
                    inputMode="decimal"
                    autoComplete="off"
                    defaultValue={initial.duration}
                    onChange={(e) => setDuration(e.target.value)}
                    {...props}
                  />
                )}
              </Field>
            </fieldset>

            <fieldset
              disabled={mode !== "range"}
              hidden={mode !== "range"}
              className="grid grid-cols-2 gap-4 sm:max-w-md"
            >
              <Field label="Start" error={error("startTime")}>
                {(props) => (
                  <Input
                    name="startTime"
                    type="time"
                    defaultValue={initial.startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    {...props}
                  />
                )}
              </Field>
              <Field label="End" error={error("endTime")}>
                {(props) => (
                  <Input
                    name="endTime"
                    type="time"
                    defaultValue={initial.endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    {...props}
                  />
                )}
              </Field>
            </fieldset>
          </div>

          <Field
            label="Description (optional)"
            error={error("description")}
            className="sm:col-span-2"
          >
            {(props) => (
              <Textarea
                name="description"
                rows={2}
                placeholder="What did you work on?"
                defaultValue={value("description", entry?.description ?? "")}
                {...props}
              />
            )}
          </Field>

          <div className="space-y-4 sm:col-span-2">
            <Checkbox
              name="billable"
              defaultChecked={initial.billable}
              onChange={(e) => setBillable(e.target.checked)}
              label="Billable"
              description="Untick for internal work you won't charge for."
            />
            <div hidden={job?.billingType === "fixed"} className="sm:max-w-xs">
              <Field
                label="Rate for this entry (optional)"
                error={error("rateOverrideCents")}
                hint={
                  job?.rateCents != null
                    ? `Excl. GST. Leave blank to use the job's rate (${formatRate(job.rateCents, job.billingType, job.currency)}).`
                    : "Excl. GST. Leave blank to use the job's rate."
                }
              >
                {(props) => (
                  <MoneyInput
                    name="rateOverrideCents"
                    placeholder={
                      job?.rateCents != null
                        ? centsToInputValue(job.rateCents)
                        : "0.00"
                    }
                    defaultValue={initial.rate}
                    onChange={(e) => setRate(e.target.value)}
                    {...props}
                  />
                )}
              </Field>
            </div>
          </div>
        </CardContent>

        {/* aria-live: screen readers announce the preview as it changes. */}
        <div
          aria-live="polite"
          className="border-t border-border bg-subtle/60 px-4 py-3 text-sm tabular-nums sm:px-5"
        >
          {preview ?? (
            <span className="text-muted">
              Choose a job and enter the time to see the amount.
            </span>
          )}
        </div>
      </Card>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <ButtonLink href={cancelHref} variant="secondary">
          Cancel
        </ButtonLink>
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}
