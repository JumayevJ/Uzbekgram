const test = require('node:test');
const assert = require('node:assert/strict');
const { PrismaClient } = require('@prisma/client');
const { ChatService } = require('../apps/api/dist/chat.js');
const { randomBytes } = require('node:crypto');

test('isolated database enforces consent and permanent global usernames', { skip: process.env.UZBEKGRAM_CONSENT_TEST !== '1' }, async () => {
  const url = new URL(process.env.DATABASE_URL || '');
  assert.equal(url.hostname, '127.0.0.1');
  assert.equal(url.pathname, '/uzbekgram_test');
  const db = new PrismaClient();
  try {
    const suffix = randomBytes(3).toString('hex');
    const alice = `alice_${suffix}`, bob = `bob_${suffix}`, groupName = `group_${suffix}`;
    const a = await db.user.create({ data: { email: `a_${suffix}@example.test`, username: alice, firstName: 'Ali' } });
    const b = await db.user.create({ data: { email: `b_${suffix}@example.test`, username: bob, firstName: 'Bob', lastSeen: new Date() } });
    const chat = new ChatService(db);
    assert.equal((await chat.publicProfile(bob)).lastSeen, null);
    await chat.updateProfile(b.id, { showActivity: true });
    assert.ok((await chat.publicProfile(bob)).lastSeen);
    const group = await chat.createGroup(a.id, { name: 'Test group', userIds: [b.id], isPublic: true, username: groupName });
    assert.equal(await db.conversationMember.count({ where: { conversationId: group.id, userId: b.id } }), 0);
    const [invite] = await chat.groupInvites(b.id, 1);
    await assert.rejects(chat.respondGroupInvite(a.id, invite.id, true));
    await chat.respondGroupInvite(b.id, invite.id, true);
    assert.equal(await db.conversationMember.count({ where: { conversationId: group.id, userId: b.id } }), 1);
    await chat.joinSpace(b.id, group.id);
    const channel = await chat.createChannel(a.id, { name: 'Private channel', isPublic: false });
    await assert.rejects(chat.joinChannel(b.id, channel.id));
    await chat.inviteToSpace(a.id, channel.id, [b.id]);
    const [channelInvite] = await chat.groupInvites(b.id, 1);
    await chat.respondGroupInvite(b.id, channelInvite.id, true);
    assert.ok((await chat.listChannels(b.id, 1)).some(row => row.id === channel.id));
    await assert.rejects(chat.updateSpace(b.id, group.id, { isPublic: false }));
    await chat.updateSpace(a.id, group.id, { isPublic: false });
    assert.deepEqual(await chat.searchSpaces(groupName, 1), []);
    await assert.rejects(chat.joinSpace(b.id, group.id));
    await db.user.update({ where: { id: b.id }, data: { username: `new_${suffix}` } });
    assert.equal((await chat.usernameAvailability(a.id, bob)).available, false);
    await assert.rejects(chat.updateSpace(a.id, group.id, { isPublic: true, username: bob }), error => error.getStatus?.() === 409);
    await assert.rejects(db.user.update({ where: { id: a.id }, data: { username: groupName } }));
    await assert.rejects(db.user.update({ where: { id: b.id }, data: { username: bob } }));
    assert.equal((await db.usernameClaim.findUnique({ where: { name: groupName } })).ownerType, 'SPACE');
  } finally { await db.$disconnect(); }
});
