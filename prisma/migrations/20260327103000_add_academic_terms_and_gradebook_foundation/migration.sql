-- Cleanup any partial objects left by a previously failed attempt
DROP TABLE IF EXISTS "AcademicTerm" CASCADE;
DROP INDEX IF EXISTS "Activity_assignmentId_termId_idx";
ALTER TABLE "Activity" DROP CONSTRAINT IF EXISTS "Activity_termId_fkey";
ALTER TABLE "Activity" DROP COLUMN IF EXISTS "termId";

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'AcademicTermStatus') THEN
        DROP TYPE "AcademicTermStatus";
    END IF;
END $$;

-- CreateEnum
CREATE TYPE "AcademicTermStatus" AS ENUM ('PLANNED', 'OPEN', 'CLOSED');

-- CreateTable
CREATE TABLE "AcademicTerm" (
    "id" UUID NOT NULL,
    "schoolYearId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "termNumber" INTEGER NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "weightPercentage" DECIMAL(5,2) NOT NULL,
    "status" "AcademicTermStatus" NOT NULL DEFAULT 'PLANNED',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AcademicTerm_pkey" PRIMARY KEY ("id")
);

-- Seed default four academic units for every existing school year
WITH school_year_days AS (
    SELECT
        sy."id" AS "schoolYearId",
        sy."startDate",
        sy."endDate",
        sy."isActive",
        GREATEST(1, (sy."endDate" - sy."startDate") + 1) AS "totalDays"
    FROM "SchoolYear" sy
),
raw_terms AS (
    SELECT
        syd."schoolYearId",
        syd."startDate",
        syd."endDate",
        syd."isActive",
        gs AS "termNumber",
        (syd."totalDays" / 4) + CASE WHEN gs <= (syd."totalDays" % 4) THEN 1 ELSE 0 END AS "segmentDays"
    FROM school_year_days syd
    CROSS JOIN generate_series(1, 4) AS gs
),
term_offsets AS (
    SELECT
        rt.*,
        COALESCE(
            SUM(rt."segmentDays") OVER (
                PARTITION BY rt."schoolYearId"
                ORDER BY rt."termNumber"
                ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
            ),
            0
        ) AS "startOffset"
    FROM raw_terms rt
)
INSERT INTO "AcademicTerm" (
    "id",
    "schoolYearId",
    "name",
    "termNumber",
    "startDate",
    "endDate",
    "weightPercentage",
    "status",
    "isActive",
    "createdAt",
    "updatedAt"
)
SELECT
    gen_random_uuid(),
    tf."schoolYearId",
    'Unidad ' || tf."termNumber",
    tf."termNumber",
    tf."startDate" + CAST(tf."startOffset" AS INTEGER),
    CASE
        WHEN tf."termNumber" = 4 THEN tf."endDate"
        ELSE tf."startDate" + CAST(tf."startOffset" AS INTEGER) + CAST(tf."segmentDays" AS INTEGER) - 1
    END,
    25.00,
    CASE
        WHEN tf."isActive" = true AND tf."termNumber" = 1 THEN 'OPEN'::"AcademicTermStatus"
        ELSE 'PLANNED'::"AcademicTermStatus"
    END,
    true,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM term_offsets tf;

-- AlterTable
ALTER TABLE "Activity" ADD COLUMN "termId" UUID;

-- Backfill existing activities into a valid unit based on their previous termNumber
UPDATE "Activity" AS a
SET "termId" = t."id"
FROM "TeacherSubjectAssignment" AS tsa,
     "AcademicTerm" AS t
WHERE a."assignmentId" = tsa."id"
  AND t."schoolYearId" = tsa."schoolYearId"
  AND t."termNumber" = CASE
      WHEN COALESCE(a."termNumber", 1) BETWEEN 1 AND 4 THEN COALESCE(a."termNumber", 1)
      ELSE 1
  END
  AND a."termId" IS NULL;

-- Ensure any edge-case activities still land in unit 1 of their school year
UPDATE "Activity" AS a
SET "termId" = t."id"
FROM "TeacherSubjectAssignment" AS tsa
JOIN "AcademicTerm" AS t
    ON t."schoolYearId" = tsa."schoolYearId"
    AND t."termNumber" = 1
WHERE a."assignmentId" = tsa."id"
  AND a."termId" IS NULL;

-- AlterTable
ALTER TABLE "Activity"
ALTER COLUMN "termId" SET NOT NULL,
DROP COLUMN "termNumber";

-- CreateIndex
CREATE UNIQUE INDEX "AcademicTerm_schoolYearId_termNumber_key" ON "AcademicTerm"("schoolYearId", "termNumber");

-- CreateIndex
CREATE INDEX "AcademicTerm_schoolYearId_isActive_idx" ON "AcademicTerm"("schoolYearId", "isActive");

-- CreateIndex
CREATE INDEX "Activity_assignmentId_termId_idx" ON "Activity"("assignmentId", "termId");

-- AddForeignKey
ALTER TABLE "AcademicTerm" ADD CONSTRAINT "AcademicTerm_schoolYearId_fkey" FOREIGN KEY ("schoolYearId") REFERENCES "SchoolYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Activity" ADD CONSTRAINT "Activity_termId_fkey" FOREIGN KEY ("termId") REFERENCES "AcademicTerm"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
