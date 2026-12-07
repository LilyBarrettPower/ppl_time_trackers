/**
 * What goes into a job's timesheet PDF. Kept apart from the drawing code so
 * pages can use it without loading the PDF library.
 */
import { partFigures, type PartFigures } from "@/lib/domain/parts";
import type {
  CurrencyCode,
  ISODate,
  JobPart,
  Minutes,
  TimeEntry,
} from "@/types/domain";

export type TimesheetEntry = Pick<
  TimeEntry,
  | "date"
  | "startTime"
  | "endTime"
  | "durationMinutes"
  | "description"
  | "billable"
> & { memberName: string };

export interface JobTimesheet {
  organisationName: string;
  clientName: string;
  jobName: string;
  /** Today in the business's time zone. */
  exportedOn: ISODate;
  /** Oldest first. */
  entries: TimesheetEntry[];
  /** In the order they were added. */
  parts: TimesheetPart[];
  currency: CurrencyCode;
  /** Whether part prices are shown excl. GST (GST-registered businesses). */
  pricesExclGst: boolean;
}

/** A part's name and quantity, with its totals (excl. GST) and margin. */
export type TimesheetPart = Pick<JobPart, "name" | "quantity"> & PartFigures;

export function toTimesheetParts(parts: readonly JobPart[]): TimesheetPart[] {
  return parts.map((p) => ({
    name: p.name,
    quantity: p.quantity,
    ...partFigures(p),
  }));
}

/** Time entries → timesheet rows, oldest first. */
export function toTimesheetEntries(
  entries: readonly TimeEntry[],
  memberName: ReadonlyMap<string, string>,
): TimesheetEntry[] {
  // Only the fields the PDF needs: rates never reach it.
  return [...entries]
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        (a.startTime ?? "").localeCompare(b.startTime ?? "") ||
        a.createdAt.localeCompare(b.createdAt),
    )
    .map((e) => ({
      date: e.date,
      startTime: e.startTime,
      endTime: e.endTime,
      durationMinutes: e.durationMinutes,
      description: e.description,
      billable: e.billable,
      memberName: memberName.get(e.memberId) ?? "Unknown",
    }));
}

/** The total, split by billable only when some of the time isn't. */
export function timesheetTotals(
  entries: readonly TimesheetEntry[],
): { label: string; minutes: Minutes }[] {
  const sum = (list: readonly TimesheetEntry[]) =>
    list.reduce((s, e) => s + e.durationMinutes, 0);
  const total = { label: "Total", minutes: sum(entries) };
  const billable = sum(entries.filter((e) => e.billable));
  if (billable === total.minutes) return [total];
  return [
    { label: "Billable", minutes: billable },
    { label: "Non-billable", minutes: total.minutes - billable },
    total,
  ];
}

/** "Kaitiaki / Phase 2", "2026-11-23" → "kaitiaki-phase-2-timesheet-2026-11-23.pdf". */
export function timesheetFilename(jobName: string, date: ISODate): string {
  const slug = jobName
    .normalize("NFD") // split letters from accents, so "ā" becomes "a"
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${slug || "job"}-timesheet-${date}.pdf`;
}
