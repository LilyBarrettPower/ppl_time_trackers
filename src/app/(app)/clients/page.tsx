import { Users } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata = { title: "Clients" };

export default function Page() {
  return (
    <>
      <PageHeader
        title="Clients"
        description="The people and businesses you work for."
      />
      <EmptyState
        icon={<Users />}
        title="Coming in Stage 4"
        description="This section is a placeholder so the navigation works."
      />
    </>
  );
}
