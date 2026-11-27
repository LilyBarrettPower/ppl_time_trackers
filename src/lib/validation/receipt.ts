import { z } from "zod";
import type { JobId } from "@/types/domain";
import { isoDate } from "./fields";

/** A receipt's details. The photo is checked separately (lib/receipts/files). */
export const receiptDetailsSchema = z.object({
  date: isoDate,
  /** Empty means no job. */
  jobId: z
    .string()
    .optional()
    .default("")
    .transform((v) => (v === "" ? null : (v as JobId))),
  note: z
    .string()
    .trim()
    .max(500, "Must be 500 characters or fewer")
    .optional()
    .default(""),
});
