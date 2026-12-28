-- CreateEnum
CREATE TYPE "PracticeScenarioStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "PracticeDifficulty" AS ENUM ('BEGINNER', 'INTERMEDIATE', 'ADVANCED');

-- CreateEnum
CREATE TYPE "LearningSessionStatus" AS ENUM ('DRAFT', 'RECORDING_UPLOADED', 'TRANSCRIPTION_QUEUED', 'TRANSCRIBING', 'TRANSCRIPTION_COMPLETED', 'ANALYSIS_QUEUED', 'ANALYZING', 'COMPLETED', 'TRANSCRIPTION_FAILED', 'ANALYSIS_FAILED', 'PARTIALLY_FAILED');

-- CreateTable
CREATE TABLE "PracticeScenario" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "context" TEXT NOT NULL,
    "difficulty" "PracticeDifficulty" NOT NULL,
    "status" "PracticeScenarioStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PracticeScenario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LearningSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "scenarioId" TEXT NOT NULL,
    "status" "LearningSessionStatus" NOT NULL DEFAULT 'DRAFT',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LearningSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PracticeScenario_slug_key" ON "PracticeScenario"("slug");

-- CreateIndex
CREATE INDEX "PracticeScenario_status_difficulty_createdAt_idx" ON "PracticeScenario"("status", "difficulty", "createdAt");

-- CreateIndex
CREATE INDEX "LearningSession_userId_createdAt_idx" ON "LearningSession"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "LearningSession_userId_status_idx" ON "LearningSession"("userId", "status");

-- CreateIndex
CREATE INDEX "LearningSession_scenarioId_idx" ON "LearningSession"("scenarioId");

-- AddForeignKey
ALTER TABLE "LearningSession" ADD CONSTRAINT "LearningSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningSession" ADD CONSTRAINT "LearningSession_scenarioId_fkey" FOREIGN KEY ("scenarioId") REFERENCES "PracticeScenario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
