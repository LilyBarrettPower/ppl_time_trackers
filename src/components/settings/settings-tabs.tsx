import { FilterTabs } from "@/components/ui/filter-tabs";

/** Switches between the two settings pages. */
export function SettingsTabs({ active }: { active: "business" | "team" }) {
  return (
    <div className="mb-6">
      <FilterTabs
        label="Settings sections"
        tabs={[
          {
            href: "/settings",
            label: "Business",
            active: active === "business",
          },
          { href: "/settings/team", label: "Team", active: active === "team" },
        ]}
      />
    </div>
  );
}
