DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ReportCardSnapshotType') THEN
        CREATE TYPE "ReportCardSnapshotType" AS ENUM ('TERM', 'FINAL');
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS "ReportCardSnapshot" (
    "id" UUID NOT NULL,
    "snapshotKey" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "type" "ReportCardSnapshotType" NOT NULL,
    "isOfficial" BOOLEAN NOT NULL DEFAULT false,
    "isLatest" BOOLEAN NOT NULL DEFAULT true,
    "studentId" UUID NOT NULL,
    "enrollmentId" UUID NOT NULL,
    "schoolYearId" UUID NOT NULL,
    "termId" UUID,
    "generatedByUserId" UUID,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReportCardSnapshot_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ReportCardSnapshot_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ReportCardSnapshot_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ReportCardSnapshot_schoolYearId_fkey" FOREIGN KEY ("schoolYearId") REFERENCES "SchoolYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ReportCardSnapshot_termId_fkey" FOREIGN KEY ("termId") REFERENCES "AcademicTerm"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ReportCardSnapshot_generatedByUserId_fkey" FOREIGN KEY ("generatedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "ReportCardSnapshot_snapshotKey_version_key"
    ON "ReportCardSnapshot"("snapshotKey", "version");

CREATE INDEX IF NOT EXISTS "ReportCardSnapshot_snapshotKey_isLatest_idx"
    ON "ReportCardSnapshot"("snapshotKey", "isLatest");

CREATE INDEX IF NOT EXISTS "ReportCardSnapshot_studentId_schoolYearId_createdAt_idx"
    ON "ReportCardSnapshot"("studentId", "schoolYearId", "createdAt");
