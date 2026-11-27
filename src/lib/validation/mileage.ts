import { z } from "zod";
import { MAX_TRIP_KM } from "@/lib/domain/mileage";
import type { JobId } from "@/types/domain";
import { isoDate } from "./fields";

/** Largest odometer reading we accept: 9,999,999 km. */
const MAX_ODOMETER = 9_999_999;

/** An odometer reading in whole km. Accepts "123,456" or "123 456". */
const odometer = (label: string) =>
  z
    .string()
    .optional()
    .default("")
    .transform((v) => v.replace(/[\s,]/g, ""))
    .refine((v) => v !== "", `Enter the ${label}`)
    .refine(
      (v) => v === "" || (/^\d+$/.test(v) && Number(v) <= MAX_ODOMETER),
      "Enter whole kilometres, e.g. 84512",
    )
    .transform(Number);

/** Empty means "no job": business driving that isn't for a client. */
const optionalJob = z
  .string()
  .optional()
  .default("")
  .transform((v) => (v === "" ? null : (v as JobId)));

const purpose = z
  .string()
  .trim()
  .max(500, "Must be 500 characters or fewer")
  .optional()
  .default("");

/** Starting a trip: the end reading comes when it's finished. */
export const tripStartSchema = z.object({
  startOdometer: odometer("start reading"),
  jobId: optionalJob,
  purpose,
});

/**
 * A whole trip: the trip form, and a started trip being finished. The
 * distance is worked out from the two readings.
 */
export const mileageTripSchema = z
  .object({
    date: isoDate,
    startOdometer: odometer("start reading"),
    endOdometer: odometer("end reading"),
    jobId: optionalJob,
    purpose,
  })
  .superRefine((trip, ctx) => {
    const km = trip.endOdometer - trip.startOdometer;
    if (km <= 0) {
      ctx.addIssue({
        code: "custom",
        path: ["endOdometer"],
        message: "Must be higher than the start reading",
      });
    } else if (km > MAX_TRIP_KM) {
      ctx.addIssue({
        code: "custom",
        path: ["endOdometer"],
        message: `That's ${km.toLocaleString("en-NZ")} km. Check the readings.`,
      });
    }
  });
