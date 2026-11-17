"use client";
// Client Component: the visible fields react to the chosen billing type
// and client, which needs state in the browser.

import { CircleAlert, Info } from "lucide-react";
import { useActionState, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Field,
  Input,
  MoneyInput,
  Select,
  Textarea,
} from "@/components/ui/form";
import { cn } from "@/lib/cn";
import { centsToInputValue } from "@/lib/domain/money";
import { formatRate } from "@/lib/format";
import type { FormState } from "@/lib/validation/form-state";
import type {
  BillingType,
  Cents,
  Client,
  Job,
  JobStatus,
} from "@/types/domain";

export type JobFormClient = Pick<
  Client,
  | "id"
  | "name"
  | "archived"
  | "currency"
  | "defaultHourlyRateCents"
  | "defaultDayRateCents"
>;

const BILLING_OPTIONS: {
  value: BillingType;
  label: string;
  description: string;
}[] = [
  {
    value: "hourly",
    label: "Hourly",
    description: "Billed for every hour logged",
  },
  {
    value: "day",
    label: "Day rate",
    description: "Hours logged ÷ hours per day",
  },
  {
    value: "fixed",
    label: "Fixed price",
    description: "One agreed price; time still tracked",
  },
];

const STATUS_OPTIONS: { value: JobStatus; label: string }[] = [
  { value: "active", label: "Active" },
  { value: "on_hold", label: "On hold" },
  { value: "completed", label: "Completed" },
];

export function JobForm({
  action,
  job,
  clients,
  orgDefaults,
  defaultClientId,
  hasEntries = false,
  submitLabel,
  cancelHref,
}: {
  action: (previous: FormState, formData: FormData) => Promise<FormState>;
  /** The job being edited; omit when creating. */
  job?: Job;
  /** Clients that can be chosen (active ones, plus the job's own client). */
  clients: JobFormClient[];
  orgDefaults: {
    hourlyRateCents: Cents | null;
    dayRateCents: Cents | null;
    hoursPerDay: number;
  };
  /** Pre-selected client for a new job (from ?client=…). */
  defaultClientId?: string;
  /** Whether time has already been logged on this job. */
  hasEntries?: boolean;
  submitLabel: string;
  cancelHref: string;
}) {
  const [state, formAction, isPending] = useActionState(action, {});
  const value = (name: string, saved: string) => state.values?.[name] ?? saved;
  const error = (name: string) => state.errors?.[name];

  // The fields are uncontrolled (the browser holds their values), but we
  // also track these two in state so the form can react as they change.
  const initialType = (state.values?.billingType ??
    job?.billingType ??
    "hourly") as BillingType;
  const initialClient = value(
    "clientId",
    job?.clientId ?? defaultClientId ?? "",
  );
  const [billingType, setBillingType] = useState<BillingType>(initialType);
  const [clientId, setClientId] = useState(initialClient);

  const client = clients.find((c) => c.id === clientId);

  /** Hint explaining what a blank rate falls back to, for the chosen client. */
  function fallbackHint(unit: "hourly" | "day"): string {
    const clientRate =
      unit === "hourly"
        ? client?.defaultHourlyRateCents
        : client?.defaultDayRateCents;
    const orgRate =
      unit === "hourly"
        ? orgDefaults.hourlyRateCents
        : orgDefaults.dayRateCents;
    if (client && clientRate != null) {
      return `Excl. GST. Leave blank to use ${client.name}'s rate (${formatRate(clientRate, unit, client.currency)}).`;
    }
    if (orgRate != null) {
      return `Excl. GST. Leave blank to use the business default (${formatRate(orgRate, unit)}).`;
    }
    return "Excl. GST. No default rate is set, so enter one here.";
  }

  const hasErrors =
    state.message || (state.errors && Object.keys(state.errors).length > 0);
  const typeChanged = job !== undefined && billingType !== job.billingType;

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
        <CardHeader title="Details" />
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Client"
            error={error("clientId")}
            className="sm:col-span-2"
          >
            {(props) => (
              <Select
                name="clientId"
                defaultValue={initialClient}
                onChange={(e) => setClientId(e.target.value)}
                {...props}
              >
                <option value="" disabled>
                  Choose a client…
                </option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.archived ? " (archived)" : ""}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field
            label="Job name"
            error={error("name")}
            className="sm:col-span-2"
          >
            {(props) => (
              <Input
                name="name"
                defaultValue={value("name", job?.name ?? "")}
                autoFocus={!job && Boolean(defaultClientId)}
                {...props}
              />
            )}
          </Field>
          <Field
            label="Description"
            error={error("description")}
            className="sm:col-span-2"
          >
            {(props) => (
              <Textarea
                name="description"
                rows={3}
                placeholder="Scope, deliverables, anything worth remembering…"
                defaultValue={value("description", job?.description ?? "")}
                {...props}
              />
            )}
          </Field>
          {job ? (
            <Field label="Status" error={error("status")}>
              {(props) => (
                <Select
                  name="status"
                  defaultValue={value("status", job.status)}
                  {...props}
                >
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          ) : (
            // New jobs always start active.
            <input type="hidden" name="status" value="active" />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader title="Billing" description="All amounts exclude GST." />
        <CardContent className="space-y-5">
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Billing type</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {BILLING_OPTIONS.map((option) => (
                // Radio buttons styled as cards. `has-checked:` styles the
                // card when the (visually hidden) radio inside it is selected.
                <label
                  key={option.value}
                  className={cn(
                    "cursor-pointer rounded-lg border border-border bg-surface p-3 transition-colors hover:bg-subtle",
                    "has-checked:border-accent has-checked:bg-accent-subtle",
                    "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent",
                  )}
                >
                  <input
                    type="radio"
                    name="billingType"
                    value={option.value}
                    defaultChecked={initialType === option.value}
                    onChange={() => setBillingType(option.value)}
                    className="sr-only"
                  />
                  <span className="block text-sm font-medium">
                    {option.label}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted">
                    {option.description}
                  </span>
                </label>
              ))}
            </div>
            {error("billingType") && (
              <p className="mt-1.5 text-sm text-danger">
                {error("billingType")}
              </p>
            )}
          </fieldset>

          {typeChanged && hasEntries && (
            <p className="flex items-start gap-2 rounded-lg bg-subtle px-3 py-2 text-sm text-muted">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
              Time already logged keeps the billing type and rate it was
              recorded with. Only new time uses the change.
            </p>
          )}

          {/*
            Fields for every billing type stay in the page; the ones that
            don't apply are just hidden. Switching back and forth keeps
            what you typed, and the schema discards the unused values.
          */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div hidden={billingType !== "hourly"}>
              <Field
                label="Hourly rate"
                error={error("hourlyRateCents")}
                hint={fallbackHint("hourly")}
              >
                {(props) => (
                  <MoneyInput
                    name="hourlyRateCents"
                    placeholder="0.00"
                    defaultValue={value(
                      "hourlyRateCents",
                      centsToInputValue(job?.hourlyRateCents ?? null),
                    )}
                    {...props}
                  />
                )}
              </Field>
            </div>
            <div hidden={billingType !== "day"}>
              <Field
                label="Day rate"
                error={error("dayRateCents")}
                hint={`${fallbackHint("day")} A day is ${orgDefaults.hoursPerDay} hours.`}
              >
                {(props) => (
                  <MoneyInput
                    name="dayRateCents"
                    placeholder="0.00"
                    defaultValue={value(
                      "dayRateCents",
                      centsToInputValue(job?.dayRateCents ?? null),
                    )}
                    {...props}
                  />
                )}
              </Field>
            </div>
            <div hidden={billingType !== "fixed"}>
              <Field
                label="Fixed price"
                error={error("fixedPriceCents")}
                hint="Excl. GST. The total agreed for the job."
              >
                {(props) => (
                  <MoneyInput
                    name="fixedPriceCents"
                    placeholder="0.00"
                    defaultValue={value(
                      "fixedPriceCents",
                      centsToInputValue(job?.fixedPriceCents ?? null),
                    )}
                    {...props}
                  />
                )}
              </Field>
            </div>
            <div hidden={billingType === "fixed"}>
              <Field
                label="Budget (optional)"
                error={error("budgetCents")}
                hint="Excl. GST. Track progress against an agreed cap."
              >
                {(props) => (
                  <MoneyInput
                    name="budgetCents"
                    placeholder="0.00"
                    defaultValue={value(
                      "budgetCents",
                      centsToInputValue(job?.budgetCents ?? null),
                    )}
                    {...props}
                  />
                )}
              </Field>
            </div>
          </div>
        </CardContent>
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
