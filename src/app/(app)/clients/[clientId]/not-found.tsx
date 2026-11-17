import { SearchX } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

/** Shown when notFound() is called for a client ID that doesn't exist. */
export default function ClientNotFound() {
  return (
    <EmptyState
      icon={<SearchX />}
      title="Client not found"
      description="It may have been removed, or the link is wrong."
      action={<ButtonLink href="/clients">Back to clients</ButtonLink>}
    />
  );
}
