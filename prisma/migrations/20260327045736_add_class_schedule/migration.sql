-- CreateEnum
CREATE TYPE "Weekday" AS ENUM ('MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY');

-- CreateTable
CREATE TABLE "ClassSchedule" (
    "id" UUID NOT NULL,
    "assignmentId" UUID NOT NULL,
    "dayOfWeek" "Weekday" NOT NULL,
    "startTime" TIME(0) NOT NULL,
    "endTime" TIME(0) NOT NULL,
    "room" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClassSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ClassSchedule_dayOfWeek_startTime_idx" ON "ClassSchedule"("dayOfWeek", "startTime");

-- CreateIndex
CREATE UNIQUE INDEX "ClassSchedule_assignmentId_dayOfWeek_startTime_key" ON "ClassSchedule"("assignmentId", "dayOfWeek", "startTime");

-- AddForeignKey
ALTER TABLE "ClassSchedule" ADD CONSTRAINT "ClassSchedule_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "TeacherSubjectAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
