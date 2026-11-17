"use client";

import { Lock } from "lucide-react";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Checkbox,
  Field,
  Input,
  MoneyInput,
  Select,
} from "@/components/ui/form";
import { FormAlert } from "@/components/ui/form-alert";
import { currencyOptions } from "@/lib/currencies";
import { centsToInputValue } from "@/lib/domain/money";
import { bpsToInputValue } from "@/lib/domain/numbers";
import type { FormState } from "@/lib/validation/form-state";
import type { Organisation } from "@/types/domain";

export function OrganisationForm({
  action,
  organisation,
  timeZones,
  todayLabel,
  canEdit,
}: {
  action: (previous: FormState, formData: FormData) => Promise<FormState>;
  organisation: Organisation;
  timeZones: string[];
  /** e.g. "Tuesday, 17 November 2026", worked out on the server. */
  todayLabel: string;
  /** False for ordinary members: they see the settings but can't change them. */
  canEdit: boolean;
}) {
  const [state, formAction, isPending] = useActionState(action, {});

  // After a failed save, refill with what was typed; otherwise show the
  // saved settings (which arrive fresh as props after a successful save).
  const value = (name: string, saved: string) => state.values?.[name] ?? saved;
  const error = (name: string) => state.errors?.[name];

  const gstChecked = state.values
    ? state.values.gstRegistered === "on"
    : organisation.gstRegistered;

  const timezone = value("timezone", organisation.timezone);
  const zones = timeZones.includes(timezone)
    ? timeZones
    : [timezone, ...timeZones];
  const currency = value("currency", organisation.currency);

  const hasErrors =
    state.message || (state.errors && Object.keys(state.errors).length > 0);

  return (
    <form action={formAction} className="space-y-6" noValidate>
      {!canEdit && (
        <p className="flex items-center gap-2 rounded-lg border border-border bg-subtle px-4 py-3 text-sm text-muted">
          <Lock className="size-4 shrink-0" aria-hidden />
          Only owners and admins can change these settings.
        </p>
      )}
      {hasErrors && (
        <FormAlert tone="error">
          {state.message ?? "Please fix the highlighted fields."}
        </FormAlert>
      )}
      {state.success && !hasErrors && (
        <FormAlert tone="success">{state.success}</FormAlert>
      )}

      {/*
        A disabled <fieldset> disables every control inside it in one go,
        which is how members get a read-only view of the same form.
      */}
      <fieldset disabled={!canEdit} className="space-y-6">
        <Card>
          <CardHeader title="Business" />
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Business name"
              error={error("name")}
              className="sm:col-span-2"
            >
              {(props) => (
                <Input
                  name="name"
                  defaultValue={value("name", organisation.name)}
                  autoComplete="organization"
                  {...props}
                />
              )}
            </Field>
            <Field
              label="Time zone"
              error={error("timezone")}
              hint={`Decides what "today" means. It's ${todayLabel} there now.`}
            >
              {(props) => (
                <Select name="timezone" defaultValue={timezone} {...props}>
                  {zones.map((zone) => (
                    <option key={zone} value={zone}>
                      {zone.replaceAll("_", " ")}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field
              label="Hours per day"
              error={error("hoursPerDay")}
              hint="Turns hours into days on day-rate jobs. Saved time keeps the value it was logged with."
            >
              {(props) => (
                <Input
                  name="hoursPerDay"
                  inputMode="decimal"
                  autoComplete="off"
                  defaultValue={value(
                    "hoursPerDay",
                    String(organisation.hoursPerDay),
                  )}
                  className="tabular-nums"
                  {...props}
                />
              )}
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader
            title="GST"
            description="Prices are always entered excl. GST."
          />
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Checkbox
                name="gstRegistered"
                defaultChecked={gstChecked}
                label="GST registered"
                description="GST is worked out when totals are shown, so changing this also changes totals for past periods."
              />
            </div>
            <Field label="GST rate" error={error("gstRateBps")}>
              {(props) => (
                <div className="relative">
                  <Input
                    name="gstRateBps"
                    inputMode="decimal"
                    autoComplete="off"
                    defaultValue={value(
                      "gstRateBps",
                      bpsToInputValue(organisation.gstRateBps),
                    )}
                    className="pr-8 tabular-nums"
                    {...props}
                  />
                  <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted">
                    %
                  </span>
                </div>
              )}
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader
            title="Default rates"
            description="Used when a client or job doesn't set its own. Changing them never re-prices saved time."
          />
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Hourly rate"
              error={error("defaultHourlyRateCents")}
              hint="Excl. GST. Leave blank for none."
            >
              {(props) => (
                <MoneyInput
                  name="defaultHourlyRateCents"
                  placeholder="0.00"
                  defaultValue={value(
                    "defaultHourlyRateCents",
                    centsToInputValue(organisation.defaultHourlyRateCents),
                  )}
                  {...props}
                />
              )}
            </Field>
            <Field
              label="Day rate"
              error={error("defaultDayRateCents")}
              hint="Excl. GST. Leave blank for none."
            >
              {(props) => (
                <MoneyInput
                  name="defaultDayRateCents"
                  placeholder="0.00"
                  defaultValue={value(
                    "defaultDayRateCents",
                    centsToInputValue(organisation.defaultDayRateCents),
                  )}
                  {...props}
                />
              )}
            </Field>
            <Field
              label="Currency"
              error={error("currency")}
              hint="The default for new clients."
            >
              {(props) => (
                <Select name="currency" defaultValue={currency} {...props}>
                  {currencyOptions(currency).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </CardContent>
        </Card>
      </fieldset>

      {canEdit && (
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          <Button type="submit" disabled={isPending}>
            {isPending ? "Saving…" : "Save settings"}
          </Button>
        </div>
      )}
    </form>
  );
}
