import { SearchX } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function ReceiptNotFound() {
  return (
    <EmptyState
      icon={<SearchX />}
      title="Receipt not found"
      description="It may have been deleted, or the link is wrong."
      action={<ButtonLink href="/receipts">Back to receipts</ButtonLink>}
    />
  );
}
