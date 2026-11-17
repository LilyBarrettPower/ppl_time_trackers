import { z } from "zod";
import type { JobId, MemberId } from "@/types/domain";
import {
  minutesBetween,
  parseDuration,
  parseTimeOfDay,
} from "@/lib/domain/time";
import {
  checkbox,
  idOf,
  isoDate,
  optionalMoney,
  optionalTimeOfDay,
} from "./fields";

/** No single entry may exceed 24 hours. */
const MAX_MINUTES = 24 * 60;

type TimingResult =
  | { ok: true; minutes: number }
  | { ok: false; field: "startTime" | "endTime" | "duration"; message: string }
  /** A time field is already invalid on its own; nothing more to say. */
  | { ok: "skip" };

const text = (value: unknown) =>
  typeof value === "string" && value !== "" ? value : null;

/**
 * Work out the duration from either start + end or a typed duration.
 *
 * Takes loosely-typed input on purpose: it also runs when OTHER fields
 * have failed (see `when` below), and then some values may be raw text.
 */
function checkTiming(value: {
  startTime?: unknown;
  endTime?: unknown;
  duration?: unknown;
}): TimingResult {
  const start = text(value.startTime);
  const end = text(value.endTime);

  let minutes: number;
  let field: "endTime" | "duration";
  if (start && end) {
    if (parseTimeOfDay(start) === null || parseTimeOfDay(end) === null) {
      return { ok: "skip" };
    }
    minutes = minutesBetween(start, end);
    field = "endTime";
  } else if (start || end) {
    return {
      ok: false,
      field: start ? "endTime" : "startTime",
      message: "Enter both a start and an end time",
    };
  } else {
    const parsed = parseDuration(text(value.duration) ?? "");
    if (parsed === null) {
      return {
        ok: false,
        field: "duration",
        message: "Enter a duration like 1.5, 1:30 or 1h 30m",
      };
    }
    minutes = parsed;
    field = "duration";
  }

  if (minutes <= 0 || minutes > MAX_MINUTES) {
    return {
      ok: false,
      field,
      message: "Duration must be more than 0 and at most 24 hours",
    };
  }
  return { ok: true, minutes };
}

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
  .superRefine(
    (entry, ctx) => {
      const timing = checkTiming(entry);
      if (timing.ok === false) {
        ctx.addIssue({
          code: "custom",
          message: timing.message,
          path: [timing.field],
        });
      }
    },
    // By default Zod skips whole-form checks once any field has failed, so
    // an empty form would say "Choose a job" but not "Enter a duration".
    // `when` makes this check always run, so every problem shows at once.
    { when: () => true },
  )
  // Only runs once everything above is valid.
  .transform((entry) => {
    const timing = checkTiming(entry);
    if (timing.ok !== true) throw new Error("unreachable: timing validated");
    // Swap the raw `duration` text for the calculated minutes.
    const { duration, ...rest } = entry;
    void duration;
    return { ...rest, durationMinutes: timing.minutes };
  });

export type TimeEntryFormInput = z.input<typeof timeEntrySchema>;
export type TimeEntryFormValues = z.output<typeof timeEntrySchema>;
