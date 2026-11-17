import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Combine class names, letting later Tailwind classes win.
 *
 *   cn("px-4 py-2", isActive && "bg-accent", className)
 *
 * clsx drops falsy values (so conditions read naturally), and twMerge
 * resolves conflicts: cn("px-4", "px-2") → "px-2". That lets a component
 * accept a `className` prop that overrides its defaults.
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
