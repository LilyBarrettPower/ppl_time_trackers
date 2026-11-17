import { AppLogo } from "./app-logo";
import { MemberSwitcher } from "./member-switcher";
import { SidebarNav } from "./sidebar-nav";

/** Desktop navigation. Hidden below the `lg` breakpoint (1024px). */
export function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-border bg-surface px-3 py-4 lg:flex">
      <div className="px-2 pb-6">
        <AppLogo />
      </div>
      <SidebarNav />
      <div className="mt-auto">
        <MemberSwitcher />
      </div>
    </aside>
  );
}
