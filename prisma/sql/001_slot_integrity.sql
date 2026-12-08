\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '10s';
LOCK TABLE public."Slot" IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM public."Slot" WHERE "end" <= "start") THEN RAISE EXCEPTION 'Invalid slot intervals exist'; END IF;
 IF EXISTS (SELECT 1 FROM public."Slot" a JOIN public."Slot" b ON a."profileId"=b."profileId" AND a.id<b.id AND a."start"<b."end" AND b."start"<a."end" WHERE a."archivedAt" IS NULL AND b."archivedAt" IS NULL) THEN RAISE EXCEPTION 'Overlapping slots exist'; END IF;
END $$;
CREATE EXTENSION IF NOT EXISTS btree_gist;
-- Recreate named constraints atomically to guarantee their definitions.
ALTER TABLE public."Slot" DROP CONSTRAINT IF EXISTS slot_valid_interval, DROP CONSTRAINT IF EXISTS slot_no_overlap;
ALTER TABLE public."Slot" ADD CONSTRAINT slot_valid_interval CHECK ("end">"start");
ALTER TABLE public."Slot" ADD CONSTRAINT slot_no_overlap EXCLUDE USING gist ("profileId" WITH =, tsrange("start","end",'[)') WITH &&) WHERE ("archivedAt" IS NULL);
COMMIT;
SELECT conname, convalidated, pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid='public."Slot"'::regclass AND conname IN ('slot_valid_interval','slot_no_overlap');
