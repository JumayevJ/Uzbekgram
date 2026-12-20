import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const file = p => fs.readFileSync(path.join(root, p), 'utf8');

test('backend and web workspaces exist', () => {
  const rootManifest = JSON.parse(file('package.json'));
  const apiManifest = JSON.parse(file('apps/api/package.json'));
  const webManifest = JSON.parse(file('apps/web/package.json'));
  assert.deepEqual(rootManifest.workspaces, ['apps/*']);
  assert.ok(apiManifest.dependencies['@nestjs/core']);
  assert.ok(apiManifest.dependencies['@prisma/client']);
  assert.ok(webManifest.dependencies.next);
  assert.ok(webManifest.dependencies['socket.io-client']);
});

test('required database relations and idempotency constraint exist', () => {
  const schema = file('apps/api/prisma/schema.prisma');
  for (const model of ['User', 'Session', 'Conversation', 'ConversationMember', 'Message', 'MessageReceipt']) {
    assert.match(schema, new RegExp(`model ${model} \\{`));
  }
  assert.match(schema, /@@unique\(\[conversationId, senderId, clientId\]\)/);
  assert.match(schema, /@@unique\(\[conversationId, userId\]\)/);
});

test('server uses real Socket.IO and persistent messages', () => {
  assert.match(file('apps/api/src/gateway.ts'), /@SubscribeMessage\('message:send'\)/);
  assert.match(file('apps/api/src/chat.ts'), /tx\.message\.create\(/);
  assert.match(file('apps/api/src/auth.ts'), /argon2\.hash\(/);
  assert.ok(fs.existsSync(path.join(root, 'apps/api/prisma/migrations/20261220_init/migration.sql')));
});
