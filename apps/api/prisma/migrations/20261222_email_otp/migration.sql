ALTER TABLE "User" ADD COLUMN "emailVerifiedAt" TIMESTAMP(3), ALTER COLUMN "passwordHash" DROP NOT NULL;

CREATE TABLE "EmailOtpAttempt" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "codeDigest" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "EmailOtpAttempt_email_idx" ON "EmailOtpAttempt"("email");
CREATE INDEX "EmailOtpAttempt_expiresAt_idx" ON "EmailOtpAttempt"("expiresAt");

CREATE TABLE "EmailOtpLimit" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "count" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "EmailOtpLimit_expiresAt_idx" ON "EmailOtpLimit"("expiresAt");
