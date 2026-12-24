ALTER TABLE "User" ADD COLUMN "showActivity" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "GroupInvite" (
  "id" UUID NOT NULL,
  "conversationId" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "respondedAt" TIMESTAMP(3),
  CONSTRAINT "GroupInvite_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "GroupInvite_status_check" CHECK ("status" IN ('PENDING', 'ACCEPTED', 'DECLINED')),
  CONSTRAINT "GroupInvite_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "GroupInvite_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "GroupInvite_conversationId_userId_key" ON "GroupInvite"("conversationId", "userId");
CREATE INDEX "GroupInvite_userId_status_createdAt_idx" ON "GroupInvite"("userId", "status", "createdAt");
