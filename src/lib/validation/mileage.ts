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

/** The trip form. The distance is worked out from the two readings. */
export const mileageTripSchema = z
  .object({
    date: isoDate,
    startOdometer: odometer("start reading"),
    endOdometer: odometer("end reading"),
    /** Empty means "no job": business driving that isn't for a client. */
    jobId: z
      .string()
      .optional()
      .default("")
      .transform((v) => (v === "" ? null : (v as JobId))),
    purpose: z
      .string()
      .trim()
      .max(500, "Must be 500 characters or fewer")
      .optional()
      .default(""),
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
