-- CreateTable
CREATE TABLE "Alarm" (
  "id" TEXT NOT NULL,
  "level" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "targetType" TEXT NOT NULL,
  "targetId" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "comment" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "Alarm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AlarmEvent" (
  "id" TEXT NOT NULL,
  "alarmId" TEXT NOT NULL,
  "eventType" TEXT NOT NULL,
  "fromStatus" TEXT,
  "toStatus" TEXT,
  "comment" TEXT,
  "operatorId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "AlarmEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Alarm_level_idx" ON "Alarm"("level");

-- CreateIndex
CREATE INDEX "Alarm_status_idx" ON "Alarm"("status");

-- CreateIndex
CREATE INDEX "Alarm_targetType_targetId_idx" ON "Alarm"("targetType", "targetId");

-- CreateIndex
CREATE INDEX "AlarmEvent_alarmId_idx" ON "AlarmEvent"("alarmId");

-- CreateIndex
CREATE INDEX "AlarmEvent_createdAt_idx" ON "AlarmEvent"("createdAt");

-- AddForeignKey
ALTER TABLE "AlarmEvent"
ADD CONSTRAINT "AlarmEvent_alarmId_fkey" FOREIGN KEY ("alarmId") REFERENCES "Alarm"("id") ON DELETE CASCADE ON UPDATE CASCADE;
