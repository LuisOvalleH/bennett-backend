DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'AcademicStage') THEN
    CREATE TYPE "AcademicStage" AS ENUM ('PREPRIMARY', 'PRIMARY', 'MIDDLE_SCHOOL');
  END IF;
END
$$;

ALTER TABLE "Grade"
ADD COLUMN IF NOT EXISTS "academicStage" "AcademicStage";

UPDATE "Grade"
SET "academicStage" = CASE
  WHEN LOWER("name") LIKE '%preprim%' OR LOWER("code") LIKE '%pre%' THEN 'PREPRIMARY'::"AcademicStage"
  WHEN LOWER("name") LIKE '%prim%' OR LOWER("code") LIKE '%prim%' THEN 'PRIMARY'::"AcademicStage"
  WHEN LOWER("name") LIKE '%bas%' OR LOWER("code") LIKE '%bas%' THEN 'MIDDLE_SCHOOL'::"AcademicStage"
  ELSE "academicStage"
END
WHERE "academicStage" IS NULL;
