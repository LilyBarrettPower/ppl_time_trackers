"use client";
// Client Component: shows the profit and margin as you type.

import { CircleAlert, Trash2 } from "lucide-react";
import { useActionState, useState } from "react";
import { deletePart } from "@/app/(app)/jobs/[jobId]/parts/actions";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Input, MoneyInput, Select } from "@/components/ui/form";
import { centsToInputValue, parseMoney } from "@/lib/domain/money";
import { parseQuantity } from "@/lib/domain/numbers";
import { partFigures } from "@/lib/domain/parts";
import { formatMoney, formatPercentBps } from "@/lib/format";
import type { FormState } from "@/lib/validation/form-state";
import type { CurrencyCode, JobPart } from "@/types/domain";

type Gst = "incl" | "excl";

export function PartForm({
  action,
  part,
  gstRateBps,
  currency,
  cancelHref,
  submitLabel,
}: {
  action: (previous: FormState, formData: FormData) => Promise<FormState>;
  /** The part being edited; omit when adding. */
  part?: JobPart;
  /** The business's GST rate, or 0 if it isn't GST registered. */
  gstRateBps: number;
  currency: CurrencyCode;
  cancelHref: string;
  submitLabel: string;
}) {
  const [state, formAction, isPending] = useActionState(action, {});
  const v = state.values;
  const error = (name: string) => state.errors?.[name];
  const gstChoice = (name: string, saved: boolean | undefined): Gst =>
    (v?.[name] as Gst | undefined) ?? (saved ? "incl" : "excl");

  // Mirrored into state so the preview can react.
  const [quantity, setQuantity] = useState(
    v?.quantity ?? (part ? String(part.quantity) : "1"),
  );
  const [cost, setCost] = useState(
    v?.costCents ?? (part?.costCents ? centsToInputValue(part.costCents) : ""),
  );
  const [costGst, setCostGst] = useState<Gst>(
    gstChoice("costIncludesGst", part?.costIncludesGst),
  );
  const [sell, setSell] = useState(
    v?.sellCents ?? (part?.sellCents ? centsToInputValue(part.sellCents) : ""),
  );
  const [sellGst, setSellGst] = useState<Gst>(
    gstChoice("sellIncludesGst", part?.sellIncludesGst),
  );

  // Blank prices count as $0.00, like the server does.
  const figures = partFigures({
    quantity: parseQuantity(quantity || "1") ?? 1,
    costCents: cost.trim() === "" ? 0 : (parseMoney(cost) ?? 0),
    costIncludesGst: costGst === "incl",
    sellCents: sell.trim() === "" ? 0 : (parseMoney(sell) ?? 0),
    sellIncludesGst: sellGst === "incl",
    gstRateBps,
  });
  const money = (cents: number) => formatMoney(cents, currency);
  const hasErrors =
    state.message || (state.errors && Object.keys(state.errors).length > 0);

  return (
    <div className="space-y-6">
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
          <CardContent className="grid gap-4 sm:grid-cols-3">
            <Field label="Part" error={error("name")} className="sm:col-span-2">
              {(props) => (
                <Input
                  name="name"
                  maxLength={200}
                  placeholder="e.g. 20A circuit breaker"
                  defaultValue={v?.name ?? part?.name ?? ""}
                  {...props}
                />
              )}
            </Field>
            <Field label="Quantity" error={error("quantity")}>
              {(props) => (
                <Input
                  name="quantity"
                  inputMode="decimal"
                  autoComplete="off"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  {...props}
                />
              )}
            </Field>

            <PriceField
              label="Cost price (each)"
              name="costCents"
              gstName="costIncludesGst"
              value={cost}
              onChange={setCost}
              gst={costGst}
              onGstChange={setCostGst}
              showGst={gstRateBps > 0}
              error={error("costCents")}
            />
            <PriceField
              label="Sell price (each)"
              name="sellCents"
              gstName="sellIncludesGst"
              value={sell}
              onChange={setSell}
              gst={sellGst}
              onGstChange={setSellGst}
              showGst={gstRateBps > 0}
              error={error("sellCents")}
            />
          </CardContent>

          {/* aria-live: screen readers announce the figures as they change. */}
          <div
            aria-live="polite"
            className="grid grid-cols-2 gap-x-4 gap-y-1 border-t border-border bg-subtle/60 px-4 py-3 text-sm tabular-nums sm:grid-cols-4 sm:px-5"
          >
            <Figure label="Cost" value={money(figures.costCents)} />
            <Figure label="Sell" value={money(figures.sellCents)} />
            <Figure
              label="Profit"
              value={money(figures.profitCents)}
              tone={figures.profitCents < 0 ? "danger" : undefined}
            />
            <Figure
              label="Margin"
              value={
                figures.marginBps === null
                  ? "—"
                  : formatPercentBps(figures.marginBps)
              }
              tone={figures.profitCents < 0 ? "danger" : undefined}
            />
            {gstRateBps > 0 && (
              <p className="col-span-full text-xs text-muted">
                Totals for the quantity, excl. GST.
              </p>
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

      {part && (
        <form
          action={deletePart}
          onSubmit={(e) => {
            if (!confirm("Delete this part? This can't be undone.")) {
              e.preventDefault();
            }
          }}
        >
          <input type="hidden" name="partId" value={part.id} />
          <Button type="submit" variant="ghost" className="text-danger">
            <Trash2 className="size-4" aria-hidden />
            Delete part
          </Button>
        </form>
      )}
    </div>
  );
}

function PriceField({
  label,
  name,
  gstName,
  value,
  onChange,
  gst,
  onGstChange,
  showGst,
  error,
}: {
  label: string;
  name: string;
  gstName: string;
  value: string;
  onChange: (value: string) => void;
  gst: Gst;
  onGstChange: (value: Gst) => void;
  showGst: boolean;
  error?: string;
}) {
  return (
    <Field
      label={label}
      error={error}
      hint="Leave blank for $0.00."
      className="sm:col-span-3 sm:max-w-md"
    >
      {(props) => (
        <div className="flex gap-2">
          <div className="flex-1">
            <MoneyInput
              name={name}
              placeholder="0.00"
              value={value}
              onChange={(e) => onChange(e.target.value)}
              {...props}
            />
          </div>
          {showGst ? (
            <Select
              name={gstName}
              aria-label={`${label}: GST`}
              value={gst}
              onChange={(e) => onGstChange(e.target.value as Gst)}
              className="w-36"
            >
              <option value="excl">Excl. GST</option>
              <option value="incl">Incl. GST</option>
            </Select>
          ) : (
            <input type="hidden" name={gstName} value="excl" />
          )}
        </div>
      )}
    </Field>
  );
}

function Figure({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "danger";
}) {
  return (
    <p>
      <span className="text-muted">{label} </span>
      <span
        className={
          tone === "danger" ? "font-medium text-danger" : "font-medium"
        }
      >
        {value}
      </span>
    </p>
  );
}
