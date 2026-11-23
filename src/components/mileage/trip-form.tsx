"use client";
// Client Component: shows the distance as you type the readings.

import { CircleAlert } from "lucide-react";
import { useActionState, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { groupByClient, type JobOption } from "@/components/time/job-options";
import { formatKm } from "@/lib/format";
import type { FormState } from "@/lib/validation/form-state";
import type { MileageTrip } from "@/types/domain";

/** "84,512" → 84512, or null if it isn't a whole number. */
function reading(text: string): number | null {
  const digits = text.replace(/[\s,]/g, "");
  return /^\d+$/.test(digits) ? Number(digits) : null;
}

export function TripForm({
  action,
  trip,
  jobs,
  today,
  suggestedStart,
  submitLabel,
}: {
  action: (previous: FormState, formData: FormData) => Promise<FormState>;
  /** The trip being edited; omit when logging a new one. */
  trip?: MileageTrip;
  jobs: JobOption[];
  /** Today in the business's time zone (YYYY-MM-DD). */
  today: string;
  /** For a new trip: the end reading of your last one. */
  suggestedStart?: number;
  submitLabel: string;
}) {
  const [state, formAction, isPending] = useActionState(action, {});
  const v = state.values;
  const error = (name: string) => state.errors?.[name];

  const [start, setStart] = useState(
    v?.startOdometer ?? String(trip?.startOdometer ?? suggestedStart ?? ""),
  );
  const [end, setEnd] = useState(
    v?.endOdometer ?? String(trip?.endOdometer ?? ""),
  );
  const startKm = reading(start);
  const endKm = reading(end);
  const distance = startKm !== null && endKm !== null ? endKm - startKm : null;

  const hasErrors =
    state.message || (state.errors && Object.keys(state.errors).length > 0);

  return (
    <form action={formAction} className="space-y-6" noValidate>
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
          <Field
            label="Date"
            error={error("date")}
            className="sm:col-span-2 sm:max-w-xs"
          >
            {(props) => (
              <Input
                name="date"
                type="date"
                defaultValue={v?.date ?? trip?.date ?? today}
                {...props}
              />
            )}
          </Field>

          <Field
            label="Start odometer (km)"
            error={error("startOdometer")}
            hint={
              !trip && suggestedStart !== undefined
                ? "Where your last trip finished."
                : undefined
            }
          >
            {(props) => (
              <Input
                name="startOdometer"
                inputMode="numeric"
                autoComplete="off"
                value={start}
                onChange={(e) => setStart(e.target.value)}
                className="tabular-nums"
                {...props}
              />
            )}
          </Field>
          <Field label="End odometer (km)" error={error("endOdometer")}>
            {(props) => (
              <Input
                name="endOdometer"
                inputMode="numeric"
                autoComplete="off"
                value={end}
                onChange={(e) => setEnd(e.target.value)}
                className="tabular-nums"
                {...props}
              />
            )}
          </Field>

          <Field label="Job" error={error("jobId")} className="sm:col-span-2">
            {(props) => (
              <Select
                name="jobId"
                defaultValue={v?.jobId ?? trip?.jobId ?? ""}
                {...props}
              >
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
            hint="Inland Revenue expects your logbook to say what each trip was for."
            className="sm:col-span-2"
          >
            {(props) => (
              <Textarea
                name="purpose"
                rows={2}
                maxLength={500}
                placeholder="e.g. Site visit, supplier pick-up"
                defaultValue={v?.purpose ?? trip?.purpose ?? ""}
                {...props}
              />
            )}
          </Field>
        </CardContent>

        <div
          aria-live="polite"
          className="border-t border-border bg-subtle/60 px-4 py-3 text-sm tabular-nums sm:px-5"
        >
          {distance === null ? (
            <span className="text-muted">
              Enter both readings to see the distance.
            </span>
          ) : distance <= 0 ? (
            <span className="text-danger">
              The end reading must be higher than the start.
            </span>
          ) : (
            <>
              Distance:{" "}
              <span className="font-semibold">{formatKm(distance)}</span>
            </>
          )}
        </div>
      </Card>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <ButtonLink href="/mileage" variant="secondary">
          Cancel
        </ButtonLink>
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}
