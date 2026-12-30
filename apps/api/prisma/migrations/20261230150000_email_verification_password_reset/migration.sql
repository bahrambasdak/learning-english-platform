ALTER TABLE "User"
  ADD COLUMN "emailVerifiedAt" TIMESTAMP(3);

CREATE TYPE "IdentityActionTokenPurpose" AS ENUM (
  'EMAIL_VERIFICATION',
  'PASSWORD_RESET'
);

CREATE TABLE "IdentityActionToken" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "purpose" "IdentityActionTokenPurpose" NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "usedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "IdentityActionToken_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "IdentityActionToken_tokenHash_key"
  ON "IdentityActionToken"("tokenHash");
CREATE INDEX "IdentityActionToken_userId_purpose_createdAt_idx"
  ON "IdentityActionToken"("userId", "purpose", "createdAt");
CREATE INDEX "IdentityActionToken_expiresAt_idx"
  ON "IdentityActionToken"("expiresAt");

ALTER TABLE "IdentityActionToken"
  ADD CONSTRAINT "IdentityActionToken_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
