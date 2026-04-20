-- AlterTable
ALTER TABLE "Alarm"
ADD COLUMN "assigneeId" TEXT,
ADD COLUMN "assignedById" TEXT,
ADD COLUMN "assignedAt" TIMESTAMP(3),
ADD COLUMN "assignmentStatus" TEXT NOT NULL DEFAULT 'unassigned';

-- CreateIndex
CREATE INDEX "Alarm_assigneeId_idx" ON "Alarm"("assigneeId");

-- CreateIndex
CREATE INDEX "Alarm_assignmentStatus_idx" ON "Alarm"("assignmentStatus");

-- AddForeignKey
ALTER TABLE "Alarm"
ADD CONSTRAINT "Alarm_assigneeId_fkey"
FOREIGN KEY ("assigneeId") REFERENCES "User"("id")
ON DELETE SET NULL
ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alarm"
ADD CONSTRAINT "Alarm_assignedById_fkey"
FOREIGN KEY ("assignedById") REFERENCES "User"("id")
ON DELETE SET NULL
ON UPDATE CASCADE;
