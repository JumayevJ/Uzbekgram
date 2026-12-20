CREATE TABLE "MessageReaction" (
  "messageId" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "emoji" TEXT NOT NULL CHECK ("emoji" IN ('👍','❤️','😂','🔥','😮','😢')),
  CONSTRAINT "MessageReaction_pkey" PRIMARY KEY ("messageId", "userId"),
  CONSTRAINT "MessageReaction_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "Message"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "MessageReaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "MessageReaction_userId_idx" ON "MessageReaction"("userId");
