-- Owner or admin can hold a car or driver as booked after the trip ends.
ALTER TABLE "car_listings" ADD COLUMN IF NOT EXISTS "manual_occupancy_hold" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "driver_profiles" ADD COLUMN IF NOT EXISTS "manual_occupancy_hold" BOOLEAN NOT NULL DEFAULT false;
