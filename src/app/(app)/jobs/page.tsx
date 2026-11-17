import { Briefcase } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata = { title: "Jobs" };

export default function Page() {
  return (
    <>
      <PageHeader title="Jobs" description="Jobs, billing types and rates." />
      <EmptyState
        icon={<Briefcase />}
        title="Coming in Stage 5"
        description="This section is a placeholder so the navigation works."
      />
    </>
  );
}
