import { z } from "zod";
import type { JobId } from "@/types/domain";
import { checkbox, idOf } from "./fields";

/** Starting a timer: which job. The description is asked for on stopping. */
export const timerStartSchema = z.object({
  jobId: idOf<JobId>("job"),
});

/** Saving a stopped timer: what was done, and when Stop was pressed. */
export const timerStopSchema = z.object({
  /** Identifies the timer, in case a different one is running by now. */
  startedAt: z.string().optional().default(""),
  /** Milliseconds since Stop was pressed. Anything odd counts as "just now". */
  stoppedMsAgo: z.coerce.number().min(0).catch(0),
  description: z
    .string()
    .trim()
    .max(1000, "Must be 1000 characters or fewer")
    .optional()
    .default(""),
  billable: checkbox,
  /** When switching jobs: the job to start a timer on once this is saved. */
  startJobId: z
    .string()
    .optional()
    .transform((v) => (v ? (v as JobId) : null)),
});
