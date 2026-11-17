"use client";
// Client Component: useActionState is a React hook, and hooks that hold
// state only run in the browser.

import { CircleAlert } from "lucide-react";
import { useActionState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Checkbox,
  Field,
  Input,
  MoneyInput,
  Select,
  Textarea,
} from "@/components/ui/form";
import { centsToInputValue } from "@/lib/domain/money";
import { formatRate } from "@/lib/format";
import type { FormState } from "@/lib/validation/form-state";
import type { Cents, Client } from "@/types/domain";

const CURRENCIES = ["NZD", "AUD", "USD", "GBP", "EUR"];

export function ClientForm({
  action,
  client,
  orgDefaults,
  submitLabel,
  cancelHref,
}: {
  /** A Server Action with the (previousState, formData) signature. */
  action: (previous: FormState, formData: FormData) => Promise<FormState>;
  /** The client being edited; omit when creating. */
  client?: Client;
  orgDefaults: {
    currency: string;
    hourlyRateCents: Cents | null;
    dayRateCents: Cents | null;
  };
  submitLabel: string;
  cancelHref: string;
}) {
  // state    = what the action last returned ({} to begin with)
  // formAction = pass to <form action>; React calls our action with it
  // isPending  = true while the server is working
  const [state, formAction, isPending] = useActionState(action, {});

  /**
   * After a failed submit, refill fields with what was typed; otherwise
   * use the client's saved values. (React resets a form after its action
   * runs, and the reset restores each field's defaultValue.)
   */
  const value = (name: string, saved: string) => state.values?.[name] ?? saved;
  const error = (name: string) => state.errors?.[name];

  const gstChecked = state.values
    ? state.values.gstApplies === "on"
    : (client?.gstApplies ?? true);

  const currency = value("currency", client?.currency ?? orgDefaults.currency);
  const currencyOptions = CURRENCIES.includes(currency)
    ? CURRENCIES
    : [currency, ...CURRENCIES];

  const rateHint = (cents: Cents | null, unit: "hourly" | "day") =>
    cents === null
      ? "Excl. GST. Leave blank if not needed."
      : `Excl. GST. Leave blank to use the business default (${formatRate(cents, unit)}).`;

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
        <CardHeader title="Details" />
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Client name"
            error={error("name")}
            className="sm:col-span-2"
          >
            {(props) => (
              <Input
                name="name"
                defaultValue={value("name", client?.name ?? "")}
                autoFocus={!client}
                autoComplete="organization"
                {...props}
              />
            )}
          </Field>
          <Field label="Contact person" error={error("contactName")}>
            {(props) => (
              <Input
                name="contactName"
                defaultValue={value("contactName", client?.contactName ?? "")}
                autoComplete="name"
                {...props}
              />
            )}
          </Field>
          <Field label="Email" error={error("email")} hint="For invoices.">
            {(props) => (
              <Input
                name="email"
                type="email"
                defaultValue={value("email", client?.email ?? "")}
                autoComplete="email"
                {...props}
              />
            )}
          </Field>
          <Field label="Phone" error={error("phone")}>
            {(props) => (
              <Input
                name="phone"
                type="tel"
                defaultValue={value("phone", client?.phone ?? "")}
                autoComplete="tel"
                {...props}
              />
            )}
          </Field>
          <Field
            label="Address"
            error={error("address")}
            className="sm:col-span-2"
          >
            {(props) => (
              <Textarea
                name="address"
                rows={2}
                defaultValue={value("address", client?.address ?? "")}
                autoComplete="street-address"
                {...props}
              />
            )}
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader
          title="Billing"
          description="Defaults for this client's jobs. Individual jobs can override them."
        />
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Hourly rate"
            error={error("defaultHourlyRateCents")}
            hint={rateHint(orgDefaults.hourlyRateCents, "hourly")}
          >
            {(props) => (
              <MoneyInput
                name="defaultHourlyRateCents"
                placeholder="0.00"
                defaultValue={value(
                  "defaultHourlyRateCents",
                  centsToInputValue(client?.defaultHourlyRateCents ?? null),
                )}
                {...props}
              />
            )}
          </Field>
          <Field
            label="Day rate"
            error={error("defaultDayRateCents")}
            hint={rateHint(orgDefaults.dayRateCents, "day")}
          >
            {(props) => (
              <MoneyInput
                name="defaultDayRateCents"
                placeholder="0.00"
                defaultValue={value(
                  "defaultDayRateCents",
                  centsToInputValue(client?.defaultDayRateCents ?? null),
                )}
                {...props}
              />
            )}
          </Field>
          <Field label="Currency" error={error("currency")}>
            {(props) => (
              <Select name="currency" defaultValue={currency} {...props}>
                {currencyOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <div className="sm:col-span-2">
            <Checkbox
              name="gstApplies"
              defaultChecked={gstChecked}
              label="Charge GST"
              description="Untick for zero-rated clients, such as overseas businesses."
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader title="Notes" description="Only visible to your team." />
        <CardContent>
          <Field label="Notes" error={error("notes")}>
            {(props) => (
              <Textarea
                name="notes"
                rows={4}
                defaultValue={value("notes", client?.notes ?? "")}
                {...props}
              />
            )}
          </Field>
        </CardContent>
      </Card>

      {/* On phones the buttons stack full-width, primary action on top. */}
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
