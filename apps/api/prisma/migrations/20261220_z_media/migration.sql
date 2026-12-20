CREATE TABLE "MessageAttachment" (
  "messageId" UUID NOT NULL PRIMARY KEY,
  "mime" TEXT NOT NULL,
  "size" INTEGER NOT NULL CHECK ("size" BETWEEN 1 AND 8388608),
  "data" BYTEA NOT NULL,
  CONSTRAINT "MessageAttachment_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "Message"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
