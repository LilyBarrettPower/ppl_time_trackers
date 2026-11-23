"use client";
// Client Component: makes the PDF in the browser and downloads it.

import { FileDown } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { timesheetFilename, type JobTimesheet } from "@/lib/pdf/timesheet-data";

/** Download a font as base64, which is how the PDF library takes it. */
async function loadFont(path: string): Promise<string> {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Couldn't load ${path}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function ExportJobPdfButton({ timesheet }: { timesheet: JobTimesheet }) {
  const [status, setStatus] = useState<"idle" | "working" | "failed">("idle");

  async function exportPdf() {
    setStatus("working");
    try {
      // The PDF library is big, so it's only downloaded when it's needed.
      const [{ renderJobTimesheet }, regular, semiBold] = await Promise.all([
        import("@/lib/pdf/job-timesheet"),
        loadFont("/fonts/Geist-Regular.ttf"),
        loadFont("/fonts/Geist-SemiBold.ttf"),
      ]);
      const doc = renderJobTimesheet(timesheet, { regular, semiBold });
      doc.save(timesheetFilename(timesheet.jobName, timesheet.exportedOn));
      setStatus("idle");
    } catch (error) {
      console.error(error);
      setStatus("failed");
    }
  }

  return (
    <div className="shrink-0 text-right">
      <Button
        variant="secondary"
        size="sm"
        disabled={status === "working"}
        onClick={exportPdf}
      >
        <FileDown className="size-4" aria-hidden />
        {status === "working" ? "Exporting…" : "Export PDF"}
      </Button>
      {status === "failed" && (
        <p role="alert" className="mt-1 text-sm text-danger">
          Couldn&apos;t make the PDF. Try again.
        </p>
      )}
    </div>
  );
}
