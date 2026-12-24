const test = require('node:test');
const assert = require('node:assert/strict');
const { ChatGateway } = require('../apps/api/dist/gateway.js');

function fixture() {
  const writes = [], events = [];
  const gateway = new ChatGateway(
    { resolveSession: async () => ({}) },
    { peers: async () => ['peer'] },
    { user: { updateMany: async query => { writes.push(query); return { count: 1 }; },
      findFirst: async () => ({ id: 'user', showActivity: true }), findMany: async () => [{ id: 'peer' }] } },
    {},
  );
  gateway.server = { to: room => ({ emit: (name, data) => events.push({ room, name, data }) }) };
  const socket = id => ({ id, connected: true, data: { userId: 'user', tokenHash: 'hash', expiresAt: Date.now() + 60000 },
    handshake: { headers: {} }, join: async () => {}, emit: () => {}, disconnect() { this.connected = false; } });
  return { gateway, writes, events, socket };
}

test('last activity is saved on first connection and last disconnect across tabs', async () => {
  const { gateway, writes, events, socket } = fixture();
  const first = socket('one'), second = socket('two');
  await gateway.handleConnection(first);
  await gateway.handleConnection(second);
  assert.equal(writes.length, 1);
  assert.equal(events.filter(e => e.data.online).length, 1);
  await gateway.handleDisconnect(first);
  assert.equal(writes.length, 1);
  await gateway.handleDisconnect(second);
  assert.equal(writes.length, 2);
  const offline = events.at(-1);
  assert.equal(offline.data.online, false);
  assert.equal(offline.data.lastSeen, writes[1].data.lastSeen.toISOString());
  assert.equal(writes[1].where.deletedAt, null);
  assert.deepEqual(writes[1].where.OR, [{ lastSeen: null }, { lastSeen: { lt: writes[1].data.lastSeen } }]);
});

test('an old disconnect cannot mark a reconnected user offline', async () => {
  const { gateway, events, socket } = fixture();
  const first = socket('one'), second = socket('two');
  await gateway.handleConnection(first);
  let finish;
  gateway.prisma.user.updateMany = () => finish ? Promise.resolve({ count: 1 }) : new Promise(resolve => { finish = resolve; });
  const disconnect = gateway.handleDisconnect(first);
  await gateway.handleConnection(second);
  finish({ count: 1 });
  await disconnect;
  assert.equal(events.filter(e => !e.data.online).length, 0);
  gateway.prisma.user.updateMany = async () => ({ count: 1 });
  await gateway.handleDisconnect(second);
});
