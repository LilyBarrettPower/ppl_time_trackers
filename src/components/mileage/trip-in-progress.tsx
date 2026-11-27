"use client";
// Client Components: start a trip now, finish it when you arrive.

import { Car, Flag, Play, X } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { cancelTrip, finishTrip, startTrip } from "@/app/(app)/mileage/actions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { FormAlert } from "@/components/ui/form-alert";
import { groupByClient, type JobOption } from "@/components/time/job-options";
import { formatKm } from "@/lib/format";

/** "84,512" → 84512, or null if it isn't a whole number. */
function reading(text: string): number | null {
  const digits = text.replace(/[\s,]/g, "");
  return /^\d+$/.test(digits) ? Number(digits) : null;
}

/** Start odometer, job and purpose. The end reading comes later. */
export function StartTripForm({
  jobs,
  suggestedStart,
}: {
  jobs: JobOption[];
  /** The end reading of your last trip. */
  suggestedStart?: number;
}) {
  const [state, action, isPending] = useActionState(startTrip, {});
  const v = state.values;
  const error = (name: string) => state.errors?.[name];

  return (
    <Card className="p-4 sm:p-5">
      <p className="mb-3 flex items-center gap-2 text-sm font-medium">
        <Car className="size-4 text-muted" aria-hidden />
        Start a trip
      </p>
      <form action={action} className="grid gap-3 sm:grid-cols-2" noValidate>
        {state.message && (
          <div className="sm:col-span-2">
            <FormAlert tone="error">{state.message}</FormAlert>
          </div>
        )}
        <Field
          label="Start odometer (km)"
          error={error("startOdometer")}
          hint={
            suggestedStart !== undefined
              ? "Where your last trip finished. Check it against the car."
              : undefined
          }
        >
          {(props) => (
            <Input
              name="startOdometer"
              inputMode="numeric"
              autoComplete="off"
              className="tabular-nums"
              defaultValue={
                v?.startOdometer ??
                (suggestedStart === undefined ? "" : String(suggestedStart))
              }
              {...props}
            />
          )}
        </Field>
        <Field label="Job" error={error("jobId")}>
          {(props) => (
            <Select name="jobId" defaultValue={v?.jobId ?? ""} {...props}>
              <option value="">No job (general business driving)</option>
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
        <Field
          label="Purpose (optional)"
          error={error("purpose")}
          className="sm:col-span-2"
        >
          {(props) => (
            <Input
              name="purpose"
              maxLength={500}
              placeholder="You can also add this when you finish"
              defaultValue={v?.purpose ?? ""}
              {...props}
            />
          )}
        </Field>
        <div className="sm:col-span-2">
          <Button type="submit" disabled={isPending}>
            <Play className="size-4 fill-current" aria-hidden />
            {isPending ? "Starting…" : "Start trip"}
          </Button>
        </div>
      </form>
    </Card>
  );
}

export interface OpenTripView {
  startedAt: string;
  startOdometer: number;
  purpose: string;
  /** e.g. "Tue 24 Nov, 8:15 am" */
  startedLabel: string;
  /** e.g. "Customer portal rebuild · Harbour Software" or "No job" */
  jobLabel: string;
}

/** The trip you've started: enter the end reading to finish it. */
export function OpenTripCard({ trip }: { trip: OpenTripView }) {
  const [state, action, isPending] = useActionState(finishTrip, {});
  const [cancelling, startCancel] = useTransition();
  const v = state.values;
  const error = (name: string) => state.errors?.[name];

  const [end, setEnd] = useState(v?.endOdometer ?? "");
  const endKm = reading(end);
  const distance = endKm === null ? null : endKm - trip.startOdometer;

  return (
    <Card className="border-accent/40 bg-accent-subtle p-4 sm:p-5">
      <div className="mb-3 flex items-start gap-3">
        <span className="relative mt-1.5 flex size-2.5 shrink-0" aria-hidden>
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent opacity-60" />
          <span className="relative inline-flex size-2.5 rounded-full bg-accent" />
        </span>
        <div className="min-w-0">
          <p className="font-medium">Trip in progress</p>
          <p className="text-sm text-muted">
            Started {trip.startedLabel} at{" "}
            <span className="font-medium text-foreground tabular-nums">
              {formatKm(trip.startOdometer)}
            </span>{" "}
            · {trip.jobLabel}
          </p>
        </div>
      </div>

      <form action={action} className="grid gap-3 sm:grid-cols-2" noValidate>
        <input type="hidden" name="startedAt" value={trip.startedAt} />
        {state.message && (
          <div className="sm:col-span-2">
            <FormAlert tone="error">{state.message}</FormAlert>
          </div>
        )}
        <Field label="End odometer (km)" error={error("endOdometer")}>
          {(props) => (
            <Input
              name="endOdometer"
              inputMode="numeric"
              autoComplete="off"
              className="tabular-nums"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
              {...props}
            />
          )}
        </Field>
        <Field label="Purpose (optional)" error={error("purpose")}>
          {(props) => (
            <Input
              name="purpose"
              maxLength={500}
              placeholder="e.g. Site visit"
              defaultValue={v?.purpose ?? trip.purpose}
              {...props}
            />
          )}
        </Field>
        {/* Its own line, so it updates as you type even after an error. */}
        <p aria-live="polite" className="text-sm tabular-nums sm:col-span-2">
          {distance !== null && distance > 0 && (
            <>
              Distance:{" "}
              <span className="font-semibold">{formatKm(distance)}</span>
            </>
          )}
        </p>
        <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
          <Button type="submit" disabled={isPending || cancelling}>
            <Flag className="size-4" aria-hidden />
            {isPending ? "Saving…" : "Finish trip"}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={isPending || cancelling}
            onClick={() => {
              if (confirm("Cancel this trip without saving it?")) {
                startCancel(() => cancelTrip());
              }
            }}
          >
            <X className="size-4" aria-hidden />
            Cancel trip
          </Button>
        </div>
      </form>
    </Card>
  );
}
