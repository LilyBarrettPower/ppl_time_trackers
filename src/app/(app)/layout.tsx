import { MobileHeader } from "@/components/layout/mobile-header";
import { Suspense } from "react";
import { MobileNav, MobileNavView } from "@/components/layout/mobile-nav";
import { Sidebar } from "@/components/layout/sidebar";
import { TripIndicator } from "@/components/mileage/trip-indicator";
import { TimerIndicator } from "@/components/time/timer-indicator";

/**
 * The app shell, shared by every page in the (app) route group.
 *
 *   Desktop (lg+):  [ Sidebar | page content ]
 *   Mobile:         [ top bar / page content / bottom tab bar ]
 *
 * Layouts stay mounted while you navigate between pages, so the sidebar
 * doesn't re-render or lose its state when you click a link.
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileHeader />
        <TimerIndicator variant="bar" />
        <TripIndicator variant="bar" />
        {/* Bottom padding on mobile stops content hiding behind the tab bar. */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-28 sm:px-6 lg:px-8 lg:pt-8 lg:pb-12">
          {children}
        </main>
      </div>
      <Suspense fallback={<MobileNavView pathname={null} />}>
        <MobileNav />
      </Suspense>
    </div>
  );
}
