import { FilterTabs } from "@/components/ui/filter-tabs";

/** Switches between the settings pages. */
export function SettingsTabs({
  active,
}: {
  active: "business" | "team" | "xero" | "account";
}) {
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
          { href: "/settings/xero", label: "Xero", active: active === "xero" },
          {
            href: "/settings/account",
            label: "Account",
            active: active === "account",
          },
        ]}
      />
    </div>
  );
}
