BEGIN;
LOCK TABLE "Booking", "Service" IN SHARE ROW EXCLUSIVE MODE;
ALTER TABLE "Booking" ADD COLUMN IF NOT EXISTS "serviceTitle" TEXT, ADD COLUMN IF NOT EXISTS "serviceMinutes" INTEGER;
UPDATE "Booking" b SET "serviceTitle"=COALESCE(b."serviceTitle",s.title), "serviceMinutes"=COALESCE(b."serviceMinutes",s.minutes) FROM "Service" s WHERE b."serviceId"=s.id AND (b."serviceTitle" IS NULL OR b."serviceMinutes" IS NULL);
COMMIT;
