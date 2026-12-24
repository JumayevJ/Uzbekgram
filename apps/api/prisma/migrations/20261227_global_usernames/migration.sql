ALTER TABLE "Conversation" ADD COLUMN "username" TEXT;
ALTER TABLE "Conversation" ADD COLUMN "isPublic" BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE "UsernameClaim" (
  "name" TEXT NOT NULL PRIMARY KEY,
  "ownerId" UUID NOT NULL,
  "ownerType" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "UsernameClaim_ownerType_check" CHECK ("ownerType" IN ('USER', 'SPACE'))
);
INSERT INTO "UsernameClaim" ("name", "ownerId", "ownerType")
SELECT lower("username"), "id", 'USER' FROM "User";

-- Preserve existing groups as private and existing directory channels as public.
DO $$
DECLARE space RECORD; candidate TEXT;
BEGIN
  FOR space IN SELECT "id", "type" FROM "Conversation" WHERE "type" IN ('GROUP', 'CHANNEL') LOOP
    LOOP
      candidate := 'ug_' || substr(md5(random()::text || clock_timestamp()::text || space."id"::text), 1, 18);
      INSERT INTO "UsernameClaim" ("name", "ownerId", "ownerType") VALUES (candidate, space."id", 'SPACE') ON CONFLICT DO NOTHING;
      EXIT WHEN FOUND;
    END LOOP;
    UPDATE "Conversation" SET "username" = candidate, "isPublic" = (space."type" = 'CHANNEL') WHERE "id" = space."id";
  END LOOP;
END $$;
CREATE UNIQUE INDEX "Conversation_username_key" ON "Conversation"("username");
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_space_identity_check" CHECK (
  ("type" = 'DIRECT' AND "username" IS NULL AND NOT "isPublic") OR
  ("type" IN ('GROUP', 'CHANNEL') AND "username" IS NOT NULL)
);

-- Claims remain after renames or account closure. The unique key also serializes concurrent claims.
CREATE FUNCTION reserve_uzbekgram_username() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."username" IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND lower(OLD."username") IS NOT DISTINCT FROM lower(NEW."username") THEN RETURN NEW; END IF;
  IF NEW."username" <> lower(NEW."username") OR NEW."username" !~ '^[a-z0-9_]{1,24}$' THEN
    RAISE EXCEPTION 'Invalid username' USING ERRCODE = '23514';
  END IF;
  INSERT INTO "UsernameClaim" ("name", "ownerId", "ownerType")
  VALUES (lower(NEW."username"), NEW."id", CASE WHEN TG_TABLE_NAME = 'User' THEN 'USER' ELSE 'SPACE' END);
  RETURN NEW;
END $$;
CREATE TRIGGER "User_reserve_username" AFTER INSERT OR UPDATE OF "username" ON "User"
FOR EACH ROW EXECUTE FUNCTION reserve_uzbekgram_username();
CREATE TRIGGER "Conversation_reserve_username" AFTER INSERT OR UPDATE OF "username" ON "Conversation"
FOR EACH ROW EXECUTE FUNCTION reserve_uzbekgram_username();
