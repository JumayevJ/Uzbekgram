CREATE TABLE "PushDevice" (
  "token" TEXT PRIMARY KEY,
  "sessionId" UUID NOT NULL REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "PushDevice_sessionId_idx" ON "PushDevice"("sessionId");
