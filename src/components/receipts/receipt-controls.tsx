"use client";
// Client Components: the receipt page's edit form and buttons.

import { CheckCircle2, RotateCcw, Trash2 } from "lucide-react";
import { useActionState, useTransition } from "react";
import {
  deleteReceipt,
  setReceiptStatus,
  updateReceipt,
} from "@/app/(app)/receipts/actions";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import type { JobOption } from "@/components/time/job-options";
import type { Receipt } from "@/types/domain";
import { ReceiptFields } from "./receipt-fields";

export function ReceiptDetailsForm({
  receipt,
  jobs,
}: {
  receipt: Pick<Receipt, "id" | "date" | "jobId" | "note">;
  jobs: JobOption[];
}) {
  const [state, action, isPending] = useActionState(
    updateReceipt.bind(null, receipt.id),
    {},
  );
  return (
    <form action={action} className="space-y-4" noValidate>
      {state.message && <FormAlert tone="error">{state.message}</FormAlert>}
      {state.success && <FormAlert tone="success">{state.success}</FormAlert>}
      <ReceiptFields
        jobs={jobs}
        errors={state.errors}
        defaults={{
          date: state.values?.date ?? receipt.date,
          jobId: state.values?.jobId ?? receipt.jobId ?? "",
          note: state.values?.note ?? receipt.note,
        }}
      />
      <Button type="submit" variant="secondary" disabled={isPending}>
        {isPending ? "Saving…" : "Save details"}
      </Button>
    </form>
  );
}

/** Mark processed (back to the list) or move it back to "to process". */
export function ReceiptStatusButton({
  receipt,
}: {
  receipt: Pick<Receipt, "id" | "status">;
}) {
  const [isPending, startTransition] = useTransition();
  const processed = receipt.status === "processed";
  return (
    <Button
      variant={processed ? "secondary" : "primary"}
      disabled={isPending}
      onClick={() =>
        startTransition(() =>
          setReceiptStatus(receipt.id, processed ? "to_process" : "processed"),
        )
      }
    >
      {processed ? (
        <RotateCcw className="size-4" aria-hidden />
      ) : (
        <CheckCircle2 className="size-4" aria-hidden />
      )}
      {processed ? "Move back to process" : "Mark as processed"}
    </Button>
  );
}

export function DeleteReceiptButton({ receiptId }: { receiptId: string }) {
  return (
    <form
      action={deleteReceipt}
      onSubmit={(e) => {
        if (
          !confirm("Delete this receipt and its photo? This can't be undone.")
        ) {
          e.preventDefault();
        }
      }}
    >
      <input type="hidden" name="receiptId" value={receiptId} />
      <Button type="submit" variant="ghost" className="text-danger">
        <Trash2 className="size-4" aria-hidden />
        Delete
      </Button>
    </form>
  );
}
