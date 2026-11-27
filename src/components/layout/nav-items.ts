import {
  Briefcase,
  Car,
  ChartColumn,
  Clock,
  LayoutDashboard,
  Receipt,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Shown in the mobile bottom bar (which has room for 5). */
  mobile: boolean;
}

/** The app's main sections. One list drives both desktop and mobile nav. */
export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard, mobile: true },
  { href: "/time", label: "Time", icon: Clock, mobile: true },
  { href: "/jobs", label: "Jobs", icon: Briefcase, mobile: true },
  { href: "/clients", label: "Clients", icon: Users, mobile: true },
  { href: "/reports", label: "Reports", icon: ChartColumn, mobile: true },
  { href: "/mileage", label: "Mileage", icon: Car, mobile: false },
  { href: "/receipts", label: "Receipts", icon: Receipt, mobile: false },
  { href: "/settings", label: "Settings", icon: Settings, mobile: false },
];

/** "/" only matches exactly; other sections also match their sub-pages. */
export function isActive(href: string, pathname: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
