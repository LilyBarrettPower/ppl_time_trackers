"use client";
// Client Component: asks for confirmation in the browser before discarding.

import { Trash2 } from "lucide-react";
import { useTransition } from "react";
import { discardTimer } from "@/app/(app)/time/actions";
import { Button } from "@/components/ui/button";

export function DiscardTimerButton({
  disabled = false,
  onDiscarded,
}: {
  disabled?: boolean;
  onDiscarded?: () => void | Promise<void>;
}) {
  const [isPending, startTransition] = useTransition();
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={disabled || isPending}
      onClick={() => {
        if (confirm("Discard this timer without saving the time?")) {
          startTransition(async () => {
            await discardTimer();
            await onDiscarded?.();
          });
        }
      }}
    >
      <Trash2 className="size-4" aria-hidden />
      Discard
    </Button>
  );
}
