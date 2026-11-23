"use client";
// Client Component: asks for confirmation in the browser before deleting.

import { Trash2 } from "lucide-react";
import { deleteTrip } from "@/app/(app)/mileage/actions";
import { Button } from "@/components/ui/button";

export function DeleteTripButton({ tripId }: { tripId: string }) {
  return (
    <form
      action={deleteTrip}
      onSubmit={(e) => {
        if (!confirm("Delete this trip? This can't be undone.")) {
          e.preventDefault();
        }
      }}
    >
      <input type="hidden" name="tripId" value={tripId} />
      <Button type="submit" variant="ghost" className="text-danger">
        <Trash2 className="size-4" aria-hidden />
        Delete trip
      </Button>
    </form>
  );
}
