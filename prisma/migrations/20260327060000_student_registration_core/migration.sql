-- AlterTable
ALTER TABLE "Parent"
ADD COLUMN "firstName" TEXT,
ADD COLUMN "lastName" TEXT,
ADD COLUMN "email" TEXT,
ADD COLUMN "phonePrimary" TEXT;

-- Backfill existing parent rows from linked users
UPDATE "Parent" AS p
SET
  "firstName" = COALESCE(u."firstName", 'Encargado'),
  "lastName" = COALESCE(u."lastName", 'Pendiente'),
  "email" = LOWER(u."email"),
  "phonePrimary" = u."phone"
FROM "User" AS u
WHERE p."userId" = u."id";

-- Ensure required names exist even for any future edge rows without a user
UPDATE "Parent"
SET
  "firstName" = COALESCE("firstName", 'Encargado'),
  "lastName" = COALESCE("lastName", 'Pendiente')
WHERE "firstName" IS NULL OR "lastName" IS NULL;

-- Relax the relation to allow guardians without portal access
ALTER TABLE "Parent"
ALTER COLUMN "userId" DROP NOT NULL,
ALTER COLUMN "firstName" SET NOT NULL,
ALTER COLUMN "lastName" SET NOT NULL;

-- Recreate the FK with SET NULL behavior
ALTER TABLE "Parent" DROP CONSTRAINT "Parent_userId_fkey";

ALTER TABLE "Parent"
ADD CONSTRAINT "Parent_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateIndex
CREATE UNIQUE INDEX "Parent_email_key" ON "Parent"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Parent_phonePrimary_key" ON "Parent"("phonePrimary");
