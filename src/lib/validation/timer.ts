import { z } from "zod";
import type { JobId } from "@/types/domain";
import { idOf } from "./fields";

/** Starting a timer: which job, and optionally what you're working on. */
export const timerStartSchema = z.object({
  jobId: idOf<JobId>("job"),
  description: z
    .string()
    .trim()
    .max(1000, "Must be 1000 characters or fewer")
    .optional()
    .default(""),
});
