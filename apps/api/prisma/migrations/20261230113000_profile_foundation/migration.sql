CREATE TYPE "CefrEstimate" AS ENUM ('A1', 'A2', 'B1', 'B2', 'C1', 'C2');
CREATE TYPE "PrimaryLearningGoal" AS ENUM (
  'TECHNICAL_INTERVIEW',
  'PROJECT_EXPLANATION',
  'PROFESSIONAL_MEETING',
  'REMOTE_WORK',
  'EVERYDAY_COMMUNICATION'
);

CREATE TABLE "UserProfile" (
  "userId" TEXT NOT NULL,
  "currentLevelEstimate" "CefrEstimate",
  "targetLevel" "CefrEstimate",
  "primaryGoal" "PrimaryLearningGoal",
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "UserProfile_pkey" PRIMARY KEY ("userId")
);

ALTER TABLE "UserProfile"
  ADD CONSTRAINT "UserProfile_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
