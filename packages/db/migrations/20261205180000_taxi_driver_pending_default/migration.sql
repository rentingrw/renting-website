-- New taxi registrations wait for admin approval instead of going live automatically.
ALTER TABLE "taxi_drivers" ALTER COLUMN "status" SET DEFAULT 'pending';

-- "approved" is a legacy value. Live taxis use "active".
UPDATE "taxi_drivers" SET status = 'active' WHERE status = 'approved';
