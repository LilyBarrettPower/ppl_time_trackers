import { z } from "zod";
import type { JobId, MemberId } from "@/types/domain";
import { minutesBetween, parseDuration } from "@/lib/domain/time";
import {
  checkbox,
  idOf,
  isoDate,
  optionalMoney,
  optionalTimeOfDay,
} from "./fields";

/** No single entry may exceed 24 hours. */
const MAX_MINUTES = 24 * 60;

/**
 * Validates the time entry form.
 *
 * Time can be given in one of two ways:
 *  - start + end time ("09:00" → "11:30"), or
 *  - a duration ("2.5", "2:30", "2h 30m").
 * Either way, the output has a single `durationMinutes` number.
 */
export const timeEntrySchema = z
  .object({
    jobId: idOf<JobId>("job"),
    memberId: idOf<MemberId>("team member"),
    date: isoDate,
    startTime: optionalTimeOfDay,
    endTime: optionalTimeOfDay,
    duration: z.string().trim().optional().default(""),
    description: z
      .string()
      .trim()
      .max(1000, "Must be 1000 characters or fewer"),
    billable: checkbox,
    /** Optional rate typed manually for this entry only. */
    rateOverrideCents: optionalMoney,
  })
  .transform(({ duration, ...entry }, ctx) => {
    let durationMinutes: number | null;

    if (entry.startTime && entry.endTime) {
      durationMinutes = minutesBetween(entry.startTime, entry.endTime);
    } else if (entry.startTime || entry.endTime) {
      ctx.addIssue({
        code: "custom",
        message: "Enter both a start and an end time",
        path: [entry.startTime ? "endTime" : "startTime"],
      });
      return z.NEVER;
    } else {
      durationMinutes = parseDuration(duration);
      if (durationMinutes === null) {
        ctx.addIssue({
          code: "custom",
          message: "Enter a duration like 1.5, 1:30 or 1h 30m",
          path: ["duration"],
        });
        return z.NEVER;
      }
    }

    if (durationMinutes <= 0 || durationMinutes > MAX_MINUTES) {
      ctx.addIssue({
        code: "custom",
        message: "Duration must be more than 0 and at most 24 hours",
        path: [entry.startTime ? "endTime" : "duration"],
      });
      return z.NEVER;
    }

    return { ...entry, durationMinutes };
  });

export type TimeEntryFormInput = z.input<typeof timeEntrySchema>;
export type TimeEntryFormValues = z.output<typeof timeEntrySchema>;
