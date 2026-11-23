/** Vehicle mileage: business trips logged from the odometer. */
import type { Kilometres, MileageTrip } from "@/types/domain";

/** Longest single trip we accept, to catch typos in odometer readings. */
export const MAX_TRIP_KM = 3_000;

type Readings = Pick<MileageTrip, "startOdometer" | "endOdometer">;

export const tripDistance = (trip: Readings): Kilometres =>
  trip.endOdometer - trip.startOdometer;

export const totalDistance = (trips: readonly Readings[]): Kilometres =>
  trips.reduce((sum, t) => sum + tripDistance(t), 0);
