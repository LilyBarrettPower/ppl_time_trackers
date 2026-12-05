"use client";
// Client Component: the Send to Xero button and its pop-up.

import { ExternalLink, Send } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import {
  loadXeroOptions,
  sendJobToXero,
  type XeroOptions,
  type XeroSendResult,
} from "@/app/(app)/settings/xero/actions";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FormAlert } from "@/components/ui/form-alert";
import { cn } from "@/lib/cn";
import { formatDate, formatDuration, formatMoney } from "@/lib/format";

export function SendToXeroButton({
  jobId,
  nothingToSend,
}: {
  jobId: string;
  /** Everything on the job has already been sent. */
  nothingToSend: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        disabled={nothingToSend}
        title={nothingToSend ? "Everything has been sent to Xero" : undefined}
        onClick={() => setOpen(true)}
      >
        <Send className="size-4" aria-hidden />
        Send to Xero
      </Button>
      {open && (
        <SendToXeroDialog jobId={jobId} onClose={() => setOpen(false)} />
      )}
    </>
  );
}

function SendToXeroDialog({
  jobId,
  onClose,
}: {
  jobId: string;
  onClose: () => void;
}) {
  const [options, setOptions] = useState<XeroOptions | null>(null);
  const [target, setTarget] = useState<string>("new");
  const [result, setResult] = useState<XeroSendResult | null>(null);
  const [isSending, startSending] = useTransition();

  // Ask Xero for the client's draft invoices when the box opens.
  useEffect(() => {
    let current = true;
    loadXeroOptions(jobId).then((loaded) => {
      if (current) setOptions(loaded);
    });
    return () => {
      current = false;
    };
  }, [jobId]);

  function send() {
    startSending(async () => {
      setResult(await sendJobToXero(jobId, target === "new" ? null : target));
    });
  }

  return (
    <Dialog title="Send to Xero" onClose={onClose}>
      <div className="mt-3 space-y-4 text-sm">
        {result?.ok ? (
          <>
            <FormAlert tone="success">
              Added {result.lineCount}{" "}
              {result.lineCount === 1 ? "line" : "lines"} to{" "}
              {result.invoiceNumber ?? "the draft invoice"} in Xero.
            </FormAlert>
            <div className="flex flex-wrap justify-between gap-2">
              <a
                href={result.link}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-accent hover:underline"
              >
                Open the invoice in Xero
                <ExternalLink className="size-4" aria-hidden />
              </a>
              <Button variant="secondary" size="sm" onClick={onClose}>
                Done
              </Button>
            </div>
          </>
        ) : !options ? (
          <p className="text-muted" aria-busy="true">
            Checking Xero…
          </p>
        ) : !options.ok ? (
          <>
            <FormAlert tone="error">{options.message}</FormAlert>
            <Button variant="secondary" size="sm" onClick={onClose}>
              Close
            </Button>
          </>
        ) : (
          <>
            <p className="text-muted">
              {[
                options.includesFixedPrice && "The fixed price",
                options.entryCount > 0 &&
                  `${options.entryCount} ${options.entryCount === 1 ? "time entry" : "time entries"} (${formatDuration(options.minutes)})`,
              ]
                .filter(Boolean)
                .join(" and ")}{" "}
              not yet in Xero will be added, one line each, excl. GST.
            </p>

            <fieldset className="space-y-2">
              <legend className="mb-1 font-medium">Add to</legend>
              <Choice
                checked={target === "new"}
                onSelect={() => setTarget("new")}
                label="A new draft invoice"
                detail={
                  options.contactName
                    ? `For ${options.contactName}`
                    : "The client will be added to Xero as a contact"
                }
              />
              {options.drafts.map((draft) => (
                <Choice
                  key={draft.invoiceId}
                  checked={target === draft.invoiceId}
                  onSelect={() => setTarget(draft.invoiceId)}
                  label={`Draft ${draft.invoiceNumber ?? "(no number)"}`}
                  detail={[
                    draft.date && formatDate(draft.date),
                    draft.reference,
                    formatMoney(
                      Math.round(draft.total * 100),
                      draft.currency ?? "NZD",
                    ),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                />
              ))}
            </fieldset>

            {result && !result.ok && (
              <FormAlert tone="error">{result.message}</FormAlert>
            )}

            <div className="flex flex-wrap justify-end gap-2">
              <Button
                variant="ghost"
                size="sm"
                disabled={isSending}
                onClick={onClose}
              >
                Cancel
              </Button>
              <Button size="sm" disabled={isSending} onClick={send}>
                <Send className="size-4" aria-hidden />
                {isSending ? "Sending…" : "Send to Xero"}
              </Button>
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}

function Choice({
  checked,
  onSelect,
  label,
  detail,
}: {
  checked: boolean;
  onSelect: () => void;
  label: string;
  detail: string;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-start gap-3 rounded-lg border p-3",
        checked ? "border-accent bg-accent-subtle" : "border-border",
      )}
    >
      <input
        type="radio"
        name="xero-target"
        checked={checked}
        onChange={onSelect}
        className="mt-0.5 accent-accent"
      />
      <span>
        <span className="block font-medium">{label}</span>
        <span className="block text-muted">{detail}</span>
      </span>
    </label>
  );
}
