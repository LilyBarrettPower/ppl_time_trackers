import { Settings } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata = { title: "Settings" };

export default function Page() {
  return (
    <>
      <PageHeader
        title="Settings"
        description="Business details, GST, rates and team members."
      />
      <EmptyState
        icon={<Settings />}
        title="Coming in Stage 8"
        description="This section is a placeholder so the navigation works."
      />
    </>
  );
}
