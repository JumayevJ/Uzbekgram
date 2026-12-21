ALTER TABLE "User" ADD COLUMN "googleSubject" TEXT;
CREATE UNIQUE INDEX "User_googleSubject_key" ON "User"("googleSubject");

CREATE TABLE "GoogleAuthAttempt" (
    "stateHash" TEXT NOT NULL,
    "verifier" TEXT NOT NULL,
    "nonce" TEXT NOT NULL,
    "intent" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "mobileChallenge" TEXT,
    "linkUserId" UUID,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "GoogleAuthAttempt_pkey" PRIMARY KEY ("stateHash")
);
CREATE INDEX "GoogleAuthAttempt_expiresAt_idx" ON "GoogleAuthAttempt"("expiresAt");

CREATE TABLE "GoogleMobileTicket" (
    "ticketHash" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "mobileChallenge" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "GoogleMobileTicket_pkey" PRIMARY KEY ("ticketHash")
);
CREATE INDEX "GoogleMobileTicket_expiresAt_idx" ON "GoogleMobileTicket"("expiresAt");
