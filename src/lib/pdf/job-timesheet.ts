/**
 * A job's timesheet as a PDF: every entry's date, times, person and
 * description, with the hours added up. No rates or amounts.
 *
 * This file pulls in a large PDF library, so import it only when someone
 * asks for a PDF (see ExportJobPdfButton). Runs in the browser, and in
 * Node for tests.
 */
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import { totalParts } from "@/lib/domain/parts";
import {
  formatDate,
  formatDuration,
  formatMoney,
  formatPercentBps,
} from "@/lib/format";
import { timesheetTotals, type JobTimesheet } from "./timesheet-data";

/** Geist (regular and semi-bold), base64-encoded. See public/fonts. */
export interface TimesheetFonts {
  regular: string;
  semiBold: string;
}

const FONT = "Geist";
const MARGIN = 15; // mm
const TEXT = "#16181d";
const MUTED = "#646b78";
const LINE = "#e3e6ea";
const ACCENT = "#0f766e";

export function renderJobTimesheet(
  timesheet: JobTimesheet,
  fonts: TimesheetFonts,
): jsPDF {
  const doc = new jsPDF({ format: "a4", unit: "mm", compress: true });
  const title = `${timesheet.jobName} timesheet`;
  doc.setProperties({ title, author: timesheet.organisationName });

  // PDFs' built-in fonts have no macrons ("Māori"), so embed our own.
  doc.addFileToVFS("Geist-Regular.ttf", fonts.regular);
  doc.addFont("Geist-Regular.ttf", FONT, "normal");
  doc.addFileToVFS("Geist-SemiBold.ttf", fonts.semiBold);
  doc.addFont("Geist-SemiBold.ttf", FONT, "bold");

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - MARGIN * 2;
  let y = MARGIN + 3;

  /** Write text (wrapping if it's long) and move down the page. */
  function write(
    text: string,
    size: number,
    style: "normal" | "bold",
    colour: string,
  ) {
    doc.setFont(FONT, style).setFontSize(size).setTextColor(colour);
    const lines: string[] = doc.splitTextToSize(text, contentWidth);
    doc.text(lines, MARGIN, y);
    y += lines.length * size * 0.45 + 1;
  }

  // ─── Heading ───
  write(timesheet.organisationName, 10, "bold", ACCENT);
  y += 4;
  write(timesheet.jobName, 18, "bold", TEXT);
  write(timesheet.clientName, 11, "normal", MUTED);
  const { entries } = timesheet;
  const first = entries[0];
  const last = entries[entries.length - 1];
  if (first) {
    write(
      first.date === last.date
        ? formatDate(first.date)
        : `${formatDate(first.date)} to ${formatDate(last.date)}`,
      10,
      "normal",
      MUTED,
    );
  }

  // The look shared by both tables.
  const tableStyle = {
    margin: { left: MARGIN, right: MARGIN, top: MARGIN, bottom: MARGIN + 5 },
    theme: "plain" as const,
    // A long description moves to the next page whole where it fits.
    rowPageBreak: "avoid" as const,
    showFoot: "lastPage" as const,
    styles: {
      font: FONT,
      fontSize: 9,
      textColor: TEXT,
      cellPadding: { top: 2, bottom: 2, left: 1.5, right: 1.5 },
      lineColor: LINE,
      lineWidth: { bottom: 0.2 },
      valign: "top" as const,
    },
    headStyles: { fontStyle: "bold" as const, textColor: MUTED },
    footStyles: { fontStyle: "bold" as const, lineWidth: 0 },
  };
  /** Where the last table ended, so the next section starts below it. */
  const afterTable = () =>
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? y;
  /** A section heading, on a new page if there's no room left for it. */
  function section(title: string) {
    if (y > pageHeight - 50) {
      doc.addPage();
      y = MARGIN + 3;
    }
    y += 6;
    write(title, 12, "bold", TEXT);
  }

  // ─── Time ───
  if (entries.length > 0) {
    if (timesheet.parts.length > 0) section("Time");
    const totals = timesheetTotals(entries);
    autoTable(doc, {
      ...tableStyle,
      startY: y + 1,
      columnStyles: {
        0: { cellWidth: 34 },
        1: { cellWidth: 25 },
        2: { cellWidth: 30 },
        4: { cellWidth: 22, halign: "right" },
      },
      head: [
        [
          "Date",
          "Time",
          "Person",
          "Description",
          { content: "Duration", styles: { halign: "right" } },
        ],
      ],
      body: entries.map((entry) => [
        formatDate(entry.date),
        entry.startTime && entry.endTime
          ? `${entry.startTime}–${entry.endTime}`
          : "",
        entry.memberName,
        [entry.description, entry.billable ? "" : "(Non-billable)"]
          .filter(Boolean)
          .join("\n"),
        formatDuration(entry.durationMinutes),
      ]),
      foot: totals.map(({ label, minutes }) => [
        { content: label, colSpan: 4, styles: { halign: "right" } },
        { content: formatDuration(minutes), styles: { halign: "right" } },
      ]),
    });
    y = afterTable() + 4;
  }

  // ─── Parts ───
  if (timesheet.parts.length > 0) {
    section("Parts");
    const money = (cents: number) => formatMoney(cents, timesheet.currency);
    const margin = (bps: number | null) =>
      bps === null ? "—" : formatPercentBps(bps);
    const right = { halign: "right" as const };
    const total = totalParts(
      timesheet.parts.map((p) => ({
        // Already totals excl. GST: add them up as one of each.
        quantity: 1,
        costCents: p.costCents,
        costIncludesGst: false,
        sellCents: p.sellCents,
        sellIncludesGst: false,
        gstRateBps: 0,
      })),
    );
    autoTable(doc, {
      ...tableStyle,
      startY: y + 1,
      columnStyles: {
        1: { cellWidth: 16, halign: "right" },
        2: { cellWidth: 26, halign: "right" },
        3: { cellWidth: 26, halign: "right" },
        4: { cellWidth: 26, halign: "right" },
        5: { cellWidth: 20, halign: "right" },
      },
      head: [
        [
          "Part",
          { content: "Qty", styles: right },
          { content: "Cost", styles: right },
          { content: "Sell", styles: right },
          { content: "Profit", styles: right },
          { content: "Margin", styles: right },
        ],
      ],
      body: timesheet.parts.map((p) => [
        p.name,
        String(p.quantity),
        money(p.costCents),
        money(p.sellCents),
        money(p.profitCents),
        margin(p.marginBps),
      ]),
      foot: [
        [
          "Total",
          "",
          { content: money(total.costCents), styles: right },
          { content: money(total.sellCents), styles: right },
          { content: money(total.profitCents), styles: right },
          { content: margin(total.marginBps), styles: right },
        ],
      ],
    });
    y = afterTable() + 4;
    doc.setFont(FONT, "normal").setFontSize(8).setTextColor(MUTED);
    doc.text(
      timesheet.pricesExclGst
        ? "Cost and sell are totals for the quantity, excl. GST."
        : "Cost and sell are totals for the quantity.",
      MARGIN,
      y,
    );
  }

  // ─── Footer: needs the total page count, so it's added last ───
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setFont(FONT, "normal").setFontSize(8).setTextColor(MUTED);
    const footerY = pageHeight - 10;
    doc.text(`Exported ${formatDate(timesheet.exportedOn)}`, MARGIN, footerY);
    doc.text(`Page ${page} of ${pages}`, pageWidth - MARGIN, footerY, {
      align: "right",
    });
  }
  return doc;
}
