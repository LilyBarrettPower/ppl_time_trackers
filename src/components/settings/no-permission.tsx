import { Lock } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

/** Shown instead of a form the current member isn't allowed to use. */
export function NoPermission({
  description = "Only owners and admins can manage the team.",
  backHref = "/settings/team",
}: {
  description?: string;
  backHref?: string;
}) {
  return (
    <EmptyState
      icon={<Lock />}
      title="You don't have permission"
      description={description}
      action={
        <ButtonLink href={backHref} variant="secondary">
          Go back
        </ButtonLink>
      }
    />
  );
}
