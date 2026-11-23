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
import { formatDate, formatDuration } from "@/lib/format";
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

  // ─── Entries ───
  const totals = timesheetTotals(entries);
  autoTable(doc, {
    startY: y + 3,
    margin: { left: MARGIN, right: MARGIN, top: MARGIN, bottom: MARGIN + 5 },
    theme: "plain",
    // A long description moves to the next page whole where it fits.
    rowPageBreak: "avoid",
    showFoot: "lastPage",
    styles: {
      font: FONT,
      fontSize: 9,
      textColor: TEXT,
      cellPadding: { top: 2, bottom: 2, left: 1.5, right: 1.5 },
      lineColor: LINE,
      lineWidth: { bottom: 0.2 },
      valign: "top",
    },
    headStyles: { fontStyle: "bold", textColor: MUTED },
    footStyles: { fontStyle: "bold", lineWidth: 0 },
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
