CREATE TYPE "ConversationType" AS ENUM ('DIRECT', 'GROUP', 'CHANNEL');
CREATE TYPE "ConversationRole" AS ENUM ('OWNER', 'MEMBER');

ALTER TABLE "Conversation" ALTER COLUMN "pairKey" DROP NOT NULL;
ALTER TABLE "Conversation" ADD COLUMN "type" "ConversationType" NOT NULL DEFAULT 'DIRECT';
ALTER TABLE "Conversation" ADD COLUMN "name" VARCHAR(80);
ALTER TABLE "Conversation" ADD COLUMN "description" VARCHAR(300) NOT NULL DEFAULT '';
ALTER TABLE "Conversation" ADD COLUMN "createdById" UUID;
ALTER TABLE "ConversationMember" ADD COLUMN "role" "ConversationRole" NOT NULL DEFAULT 'MEMBER';

ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Conversation_type_updatedAt_idx" ON "Conversation"("type", "updatedAt");
CREATE INDEX "Conversation_createdById_idx" ON "Conversation"("createdById");
