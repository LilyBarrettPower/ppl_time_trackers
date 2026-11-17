"use client";
// Client Component: asks for confirmation in the browser before deleting.

import { Trash2 } from "lucide-react";
import { deleteTimeEntry } from "@/app/(app)/time/actions";
import { Button } from "@/components/ui/button";

/**
 * Deleting time is permanent (unlike archiving a client), so we confirm
 * first. Cancelling the dialog stops the form from submitting.
 */
export function DeleteEntryButton({
  entryId,
  returnTo,
}: {
  entryId: string;
  returnTo: string;
}) {
  return (
    <form
      action={deleteTimeEntry}
      onSubmit={(e) => {
        if (!confirm("Delete this time entry? This can't be undone.")) {
          e.preventDefault();
        }
      }}
    >
      <input type="hidden" name="entryId" value={entryId} />
      <input type="hidden" name="returnTo" value={returnTo} />
      <Button type="submit" variant="ghost" className="text-danger">
        <Trash2 className="size-4" aria-hidden />
        Delete entry
      </Button>
    </form>
  );
}
