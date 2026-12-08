BEGIN;
LOCK TABLE "Photo" IN ACCESS EXCLUSIVE MODE;
ALTER TABLE "Photo" ADD COLUMN IF NOT EXISTS "position" INTEGER NOT NULL DEFAULT 0;
WITH ranked AS (
 SELECT id, (row_number() OVER (PARTITION BY "profileId" ORDER BY "position", id)-1)::integer AS pos FROM "Photo"
)
UPDATE "Photo" p SET "position"=r.pos FROM ranked r WHERE p.id=r.id AND p."position"<>r.pos;
CREATE INDEX IF NOT EXISTS "Photo_profileId_position_idx" ON "Photo" ("profileId", "position");
COMMIT;
