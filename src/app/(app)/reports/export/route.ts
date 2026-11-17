import type { NextRequest } from "next/server";
import { toCsv, type CsvCell } from "@/lib/csv";
import { calculateEntryAmount } from "@/lib/domain/billing";
import { gstApplies } from "@/lib/domain/gst";
import { centsToInputValue } from "@/lib/domain/money";
import { loadReport } from "@/lib/reports/load-report";
import { getCurrentMember } from "@/lib/session/current-member";

/**
 * GET /reports/export?…same filters as the reports page…
 *
 * A Route Handler: returns a file instead of a page. One row per time
 * entry, oldest first, in a shape accountants and Xero can import.
 * Amounts are excl. GST, with a "GST applies" column; GST itself is left
 * to the invoice/accounting system, which calculates it on the total.
 */
export async function GET(request: NextRequest) {
  // Same check as every Server Action: who is asking?
  const member = await getCurrentMember();
  const params = Object.fromEntries(request.nextUrl.searchParams);
  const { organisation, clients, jobs, members, entries, range } =
    await loadReport(member, params);

  const jobById = new Map(jobs.map((j) => [j.id, j]));
  const clientById = new Map(clients.map((c) => [c.id, c]));
  const memberName = new Map(members.map((m) => [m.id, m.name]));

  const header: CsvCell[] = [
    "Date",
    "Team member",
    "Client",
    "Job",
    "Description",
    "Start",
    "End",
    "Hours",
    "Billable",
    "Billing type",
    "Rate (excl. GST)",
    "Amount (excl. GST)",
    "Currency",
    "GST applies",
  ];

  const rows = [...entries].reverse().flatMap((entry): CsvCell[][] => {
    const job = jobById.get(entry.jobId);
    const client = job && clientById.get(job.clientId);
    if (!job || !client) return [];
    return [
      [
        entry.date,
        memberName.get(entry.memberId) ?? "",
        client.name,
        job.name,
        entry.description,
        entry.startTime,
        entry.endTime,
        // Decimal hours, as used on invoices: 135 min → 2.25
        Number((entry.durationMinutes / 60).toFixed(2)),
        entry.billable,
        entry.billingType,
        entry.rateCents === null ? null : centsToInputValue(entry.rateCents),
        centsToInputValue(calculateEntryAmount(entry)),
        client.currency,
        gstApplies(organisation, client),
      ],
    ];
  });

  const period =
    range.from && range.to ? `${range.from}-to-${range.to}` : "all-time";
  // A byte-order mark at the start tells Excel the file is UTF-8, so text
  // like "Māori" stays intact. (Written as a char code: it is invisible.)
  const BOM = String.fromCharCode(0xfeff);
  return new Response(BOM + toCsv([header, ...rows]), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="time-report-${period}.csv"`,
      // Business data: never let a browser or proxy cache it.
      "Cache-Control": "private, no-store",
    },
  });
}
