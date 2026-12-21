import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(new URL('../apps/api/package.json', import.meta.url));
const digest = value => createHash('sha256').update(value).digest('hex');
const cookie = res => res.headers.getSetCookie().find(value => !value.includes('=;'))?.split(';')[0];

test('Google login, invited registration, existing account linking and one-use Android exchange', {
  skip: process.env.UZBEKGRAM_GOOGLE_TEST !== '1', timeout: 30_000,
}, async t => {
  const db = new URL(process.env.DATABASE_URL);
  assert.ok(['127.0.0.1', 'localhost'].includes(db.hostname), 'Run this test against a local test database');
  require('reflect-metadata');
  const { NestFactory } = require('@nestjs/core');
  const { AppModule } = require('./dist/app.module.js');
  const { OAuth2Client } = require('google-auth-library');
  const app = await NestFactory.create(AppModule, { logger: false });
  t.after(() => app.close());
  await app.listen(0, '127.0.0.1');
  const base = await app.getUrl();
  Object.assign(process.env, { WEB_ORIGIN: base, GOOGLE_CALLBACK_ORIGIN: base, GOOGLE_CLIENT_ID: 'fixture.apps.googleusercontent.com', GOOGLE_CLIENT_SECRET: 'local-fixture', BETA_INVITE_CODE: 'local-test-invite' });
  const unique = randomUUID();
  const identity = { sub: `new-${unique}`, email: `new-${unique}@example.test`, email_verified: true, given_name: 'Tester', family_name: 'Google', nonce: '' };
  // Only the upstream token exchange is stubbed. The routes, cookies, state and database are real.
  const exchange = t.mock.method(OAuth2Client.prototype, 'getToken', async () => ({ tokens: { id_token: 'fixture' } }));
  t.mock.method(OAuth2Client.prototype, 'verifyIdToken', async () => ({ getPayload: () => ({ ...identity }) }));
  const request = (path, data, sid) => fetch(base + path, {
    redirect: 'manual', headers: { ...(data ? { Origin: base, 'Content-Type': 'application/json' } : {}), ...(sid ? { Cookie: sid } : {}) },
    ...(data ? { method: 'POST', body: JSON.stringify(data) } : {}),
  });
  const route = '/api/auth/google';
  const start = (intent, extra = {}, sid) => request(`${route}/start`, { channel: 'web', intent, ...extra }, sid);
  const callback = (url, sid) => request(`${route}/callback?code=fixture&state=${url.searchParams.get('state')}`, undefined, sid);
  const webFlow = async (intent, extra = {}, signedIn) => {
    const started = await start(intent, extra, signedIn);
    assert.equal(started.status, 201);
    const url = new URL((await started.json()).url);
    assert.equal(url.origin, 'https://accounts.google.com');
    assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
    identity.nonce = url.searchParams.get('nonce');
    return { url, sid: [cookie(started), signedIn].filter(Boolean).join('; ') };
  };
  assert.equal((await start('register')).status, 403);
  const created = await webFlow('register', { inviteCode: 'local-test-invite' });
  assert.match((await callback(created.url)).headers.get('location'), /google=expired/);
  assert.equal(exchange.mock.callCount(), 0);
  const registered = await callback(created.url, created.sid);
  assert.equal(new URL(registered.headers.get('location')).pathname, '/chat');
  const account = await (await request('/api/auth/me', undefined, cookie(registered))).json();
  assert.equal(account.user.email, identity.email);
  assert.match((await callback(created.url, created.sid)).headers.get('location'), /google=expired/);
  const login = await webFlow('login');
  identity.nonce = 'not-the-issued-nonce';
  assert.match((await callback(login.url, login.sid)).headers.get('location'), /google=invalid/);

  const verifier = 'a'.repeat(64);
  const first = await start('login', { channel: 'mobile', challenge: digest(verifier) });
  assert.equal(first.status, 201);
  const launch = new URL((await first.json()).url);
  const opened = await request(launch.pathname + launch.search);
  // Parse the redirect only from the server's actual browser launch.
  assert.equal(opened.status, 303);
  const mobileGoogle = new URL(opened.headers.get('location'));
  identity.nonce = mobileGoogle.searchParams.get('nonce');
  const completed = await callback(mobileGoogle, cookie(opened));
  const deepLink = new URL(completed.headers.get('location'));
  assert.equal(deepLink.protocol, 'uzbekgram:');
  const ticket = deepLink.searchParams.get('ticket');
  assert.ok(ticket);
  const redeem = proof => request(`${route}/mobile/exchange`, { ticket, verifier: proof });
  assert.equal((await redeem('b'.repeat(64))).status, 401);
  const issued = await redeem(verifier);
  assert.equal(issued.status, 201);
  assert.equal((await issued.json()).user.id, account.user.id);
  assert.equal((await redeem(verifier)).status, 401);

  identity.sub = `existing-${unique}`;
  identity.email = `old-${unique}@example.test`;
  const existing = await request('/api/auth/register', { username: `old_${unique.slice(0, 8)}`, email: identity.email, firstName: 'Existing', password: 'local-test-password', inviteCode: 'local-test-invite' });
  assert.equal(existing.status, 201);
  const existingUser = await existing.json();
  const existingLogin = await webFlow('login');
  assert.match((await callback(existingLogin.url, existingLogin.sid)).headers.get('location'), /google=existing/);
  const link = await webFlow('link', {}, cookie(existing));
  assert.match((await callback(link.url, link.sid)).headers.get('location'), /google=linked/);
  const linkedLogin = await webFlow('login');
  const linked = await callback(linkedLogin.url, linkedLogin.sid);
  const preserved = await (await request('/api/auth/me', undefined, cookie(linked))).json();
  assert.equal(preserved.user.id, existingUser.user.id);
});
