// Run AFTER `docker compose up --build` is healthy:
// UZBEKGRAM_LIVE_TEST=1 npm run check:live
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire(new URL('../apps/web/package.json', import.meta.url));
const { io } = require('socket.io-client');
const base = process.env.UZBEKGRAM_API_URL || 'http://localhost:4000';

async function api(path, token, method = 'GET', body) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { ...(token ? { Cookie: token } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const result = await response.json();
  return { status: response.status, body: result, cookie: response.headers.get('set-cookie')?.split(';')[0] };
}
function socket(cookie) {
  const connection = io(`${base}/chat`, { transports: ['websocket'], extraHeaders: { Cookie: cookie }, reconnection: false, forceNew: true });
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { connection.disconnect(); reject(new Error('WebSocket connection timed out')); }, 9000);
    connection.once('connect', () => { clearTimeout(timeout); resolve(connection); });
    connection.once('connect_error', error => { clearTimeout(timeout); reject(error); });
  });
}
function eventOnce(client, event) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`${event} was not received`)), 9000);
    client.once(event, data => { clearTimeout(timeout); resolve(data); });
  });
}

test('two users register, discover each other and exchange persisted real-time messages; third user is denied',
  { skip: process.env.UZBEKGRAM_LIVE_TEST !== '1', timeout: 35000 }, async t => {
    const unique = randomUUID().replaceAll('-', '').slice(0, 12);
    const account = async letter => {
      const username = `test_${letter}_${unique}`;
      const registered = await api('/api/auth/register', null, 'POST', {
        firstName: `Tester ${letter}`, lastName: 'Uzbekgram', username, email: `${username}@example.test`, password: `A-strong-password-${unique}`,
      });
      assert.equal(registered.status, 201, JSON.stringify(registered.body));
      assert.ok(registered.cookie);
      return { user: registered.body.user, cookie: registered.cookie };
    };
    const [a, b, c] = await Promise.all([account('a'), account('b'), account('c')]);
    const search = await api(`/api/users/search?q=${b.user.username}`, a.cookie);
    assert.equal(search.status, 200);
    assert.ok(search.body.some(user => user.id === b.user.id));
    const direct = await api('/api/conversations/direct', a.cookie, 'POST', { userId: b.user.id });
    assert.equal(direct.status, 201);
    const conversationId = direct.body.id;
    const repeat = await api('/api/conversations/direct', b.cookie, 'POST', { userId: a.user.id });
    assert.equal(repeat.body.id, conversationId);
    const denied = await api(`/api/conversations/${conversationId}/messages`, c.cookie);
    assert.equal(denied.status, 403);
    const sa = await socket(a.cookie);
    const sb = await socket(b.cookie);
    const sc = await socket(c.cookie);
    t.after(() => { sa.disconnect(); sb.disconnect(); sc.disconnect(); });
    await assert.rejects(socket('uzbekgram_sid=invalid'));
    const forged = await sc.timeout(8000).emitWithAck('message:send', { conversationId, clientId: randomUUID(), content: 'Denied' });
    assert.equal(forged.ok, false);
    const incoming = eventOnce(sb, 'message:new');
    const clientId = randomUUID();
    const sent = await new Promise((resolve, reject) => sa.timeout(8000).emit('message:send', {
      conversationId, clientId, content: 'Salom, Uzbekgram!',
    }, (error, result) => error ? reject(error) : resolve(result)));
    assert.equal(sent.ok, true);
    const received = await incoming;
    assert.equal(received.content, 'Salom, Uzbekgram!');
    assert.equal(received.clientId, clientId);
    const history = await api(`/api/conversations/${conversationId}/messages`, b.cookie);
    assert.ok(history.body.messages.some(msg => msg.id === received.id));
    const status = await new Promise((resolve, reject) => sb.timeout(8000).emit('message:read', { messageId: received.id },
      (err, result) => err ? reject(err) : resolve(result)));
    assert.equal(status.ok, true);
    // Simulate a retry: same client message ID must not create a duplicate database row.
    const duplicate = await new Promise((resolve, reject) => sa.timeout(8000).emit('message:send', {
      conversationId, clientId, content: 'Salom, Uzbekgram!',
    }, (err, result) => err ? reject(err) : resolve(result)));
    assert.equal(duplicate.message.id, received.id);
    // Ownership and same-conversation reply validation.
    const replyEvent = eventOnce(sa, 'message:new');
    const reply = await sb.timeout(8000).emitWithAck('message:send', {conversationId, clientId:randomUUID(), content:'Reply', replyToId:received.id});
    assert.equal(reply.ok, true);
    assert.equal((await replyEvent).replyTo.id, received.id);
    const unauthorized = await sb.timeout(8000).emitWithAck('message:edit', {messageId:received.id, content:'Forbidden'});
    assert.equal(unauthorized.ok, false);
    const outsiderDelete = await sc.timeout(8000).emitWithAck('message:delete', {messageId:received.id});
    assert.equal(outsiderDelete.ok, false);
    const searchPath = `/api/conversations/${conversationId}/messages/search?q=`;
    assert.equal((await api(searchPath+'salom', c.cookie)).status, 403);
    assert.equal((await api(searchPath+'s', b.cookie)).status, 400);
    assert.equal((await api(searchPath+'SALOM', b.cookie)).body[0].id, received.id);
    assert.equal((await api(searchPath+'%25%25', b.cookie)).body.length, 0);
    assert.equal((await sc.timeout(8000).emitWithAck('message:reaction', {messageId:received.id, emoji:'👍'})).ok, false);
    assert.equal((await sb.timeout(8000).emitWithAck('message:reaction', {messageId:received.id, emoji:'bad'})).ok, false);
    const reactionEvent = eventOnce(sa, 'message:reaction');
    assert.equal((await sb.timeout(8000).emitWithAck('message:reaction', {messageId:received.id, emoji:'👍'})).ok, true);
    assert.equal((await reactionEvent).emoji, '👍');
    assert.equal((await sb.timeout(8000).emitWithAck('message:reaction', {messageId:received.id, emoji:'🔥'})).ok, true);
    assert.deepEqual((await api(searchPath+'salom', b.cookie)).body[0].reactions, [{userId:b.user.id,emoji:'🔥'}]);
    assert.equal((await sb.timeout(8000).emitWithAck('message:reaction', {messageId:received.id, emoji:null})).ok, true);
    assert.deepEqual((await api(searchPath+'salom', b.cookie)).body[0].reactions, []);
    assert.equal((await sb.timeout(8000).emitWithAck('message:reaction', {messageId:received.id, emoji:'❤️'})).ok, true);
    const editEvent = eventOnce(sb, 'message:updated');
    const edit = await sa.timeout(8000).emitWithAck('message:edit', {messageId:received.id, content:'Edited'});
    assert.equal(edit.ok, true);
    assert.equal((await editEvent).content, 'Edited');
    const deleteEvent = eventOnce(sb, 'message:updated');
    const deleted = await sa.timeout(8000).emitWithAck('message:delete', {messageId:received.id});
    assert.equal(deleted.ok, true);
    assert.ok((await deleteEvent).deletedAt);
    assert.equal((await api(searchPath+'Edited', b.cookie)).body.length, 0);
    assert.equal((await sb.timeout(8000).emitWithAck('message:reaction', {messageId:received.id, emoji:'👍'})).ok, false);
    const persisted = await api(`/api/conversations/${conversationId}/messages`, b.cookie);
    const deletedRow = persisted.body.messages.find(m => m.id === received.id);
    assert.equal(deletedRow.content, '');
    assert.deepEqual(deletedRow.reactions, []);
    assert.ok(deletedRow.deletedAt);
    assert.equal(persisted.body.messages.find(m => m.id === reply.message.id).replyTo.content, '');
    sb.disconnect();
    const offline = await sa.timeout(8000).emitWithAck('message:send', {conversationId, clientId:randomUUID(), content:'Offline recovery'});
    assert.equal(offline.ok, true);
    const recovered = await api(`/api/conversations/${conversationId}/messages`, b.cookie);
    assert.ok(recovered.body.messages.some(m => m.id === offline.message.id));
    const loggedOut = eventOnce(sa, 'disconnect');
    const logout = await api('/api/auth/logout', a.cookie, 'POST', {});
    assert.equal(logout.status, 201);
    await loggedOut;
    assert.equal((await api('/api/auth/me', a.cookie)).status, 401);
    await assert.rejects(socket(a.cookie));
  });

test('native bearer session, push registration, authenticated media upload and download', {skip:process.env.UZBEKGRAM_LIVE_TEST!=='1',timeout:35000},async t=>{
  const unique=randomUUID().replaceAll('-','').slice(0,12);
  async function native(letter){
    const username='native_'+letter+'_'+unique;
    const result=await api('/api/auth/mobile/register',null,'POST',{username,firstName:letter,email:username+'@example.test',password:'Native-test-123456'});
    assert.equal(result.status,201);
    assert.equal(result.cookie,undefined);
    assert.match(result.body.token,/^[0-9a-f]{64}$/);
    return result.body;
  }
  async function bearer(path,token,method='GET',body){
    return fetch(base+path,{method,headers:{Authorization:'Bearer '+token,...(body&&!(body instanceof FormData)?{'Content-Type':'application/json'}:{})},...(body?{body:body instanceof FormData?body:JSON.stringify(body)}:{})});
  }
  const [a,b,c]=await Promise.all(['a','b','c'].map(native));
  assert.equal((await bearer('/api/auth/me',a.token)).status,200);
  assert.equal((await bearer('/api/auth/me','fake')).status,401);
  const direct=await bearer('/api/conversations/direct',a.token,'POST',{userId:b.user.id});
  assert.equal(direct.status,201);
  const conv=(await direct.json()).id;
  const sb=io(base+'/chat',{auth:{token:b.token},transports:['websocket'],forceNew:true,reconnection:false});
  t.after(()=>sb.disconnect());
  await eventOnce(sb,'connect');
  const sent=await sb.timeout(8000).emitWithAck('message:send',{conversationId:conv,clientId:randomUUID(),content:'Native message'});
  assert.equal(sent.ok,true);
  assert.equal((await bearer('/api/push/register',b.token,'POST',{token:'invalid'})).status,400);
  assert.equal((await bearer('/api/push/register',b.token,'POST',{token:'ExpoPushToken[test_'+unique+']'})).status,201);
  // Tiny PNG fixture; binary equality is checked after a real upload.
  const data=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aF0sAAAAASUVORK5CYII=','base64');
  function form(bytes=data,type='image/png'){
    const payload=new FormData();
    payload.append('clientId',randomUUID());
    payload.append('file',new Blob([bytes],{type}),'pixel.png');
    return payload;
  }
  const uploadPath='/api/conversations/'+conv+'/media';
  assert.equal((await bearer(uploadPath,c.token,'POST',form())).status,403);
  assert.equal((await bearer(uploadPath,a.token,'POST',form(Buffer.from('not png')))).status,400);
  const mediaEvent=eventOnce(sb,'message:new');
  const upload=await bearer(uploadPath,a.token,'POST',form());
  assert.equal(upload.status,201);
  const msg=await upload.json();
  assert.equal(msg.attachment.mime,'image/png');
  assert.equal(msg.attachment.size,data.length);
  assert.equal(msg.attachment.data,undefined);
  assert.equal((await mediaEvent).id,msg.id);
  const download='/api/messages/'+msg.id+'/media';
  assert.equal((await bearer(download,c.token)).status,403);
  const downloaded=await bearer(download,b.token);
  assert.equal(downloaded.status,200);
  assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()),data);
  const history=await (await bearer('/api/conversations/'+conv+'/messages',b.token)).json();
  assert.equal(history.messages.find(m=>m.id===msg.id).attachment.data,undefined);
  const disconnected=eventOnce(sb,'disconnect');
  assert.equal((await bearer('/api/auth/logout',b.token,'POST',{})).status,201);
  await disconnected;
  assert.equal((await bearer(download,b.token)).status,401);
});
