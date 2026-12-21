import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(new URL('../apps/api/package.json', import.meta.url));

test('email codes preserve legacy accounts, create new users, expire and cannot be reused', {
  skip: process.env.UZBEKGRAM_EMAIL_TEST !== '1', timeout: 30_000,
}, async t => {
  const database = new URL(process.env.DATABASE_URL);
  assert.ok(['127.0.0.1','localhost'].includes(database.hostname), 'Test requires an isolated local database');
  require('reflect-metadata');
  const { NestFactory } = require('@nestjs/core');
  const { AppModule } = require('./dist/app.module.js');
  const { PrismaService } = require('./dist/prisma.js');
  const app = await NestFactory.create(AppModule,{logger:false});
  t.after(()=>app.close());
  await app.listen(0,'127.0.0.1');
  const base = await app.getUrl();
  const prisma = app.get(PrismaService);
  const http = globalThis.fetch;
  const mail = new Map();
  // Intercept only the outbound provider request. All user-facing requests use real HTTP and PostgreSQL.
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    if(url!=='https://api.brevo.com/v3/smtp/email')return http(url,options);
    assert.equal(options.headers['api-key'],'fixture-key');
    const body=JSON.parse(options.body);
    assert.equal(body.sender.email,'sender@example.test');
    mail.set(body.to[0].email,body.textContent.match(/\b\d{6}\b/)[0]);
    return Response.json({messageId:'fixture'},{status:201});
  });
  const call=(route,body,headers={})=>http(base+route,{
    headers:{Origin:base,...(body?{'Content-Type':'application/json'}:{}),...headers},
    ...(body?{method:'POST',body:JSON.stringify(body)}:{}),
  });
  const cookie=response=>response.headers.getSetCookie()[0]?.split(';')[0];
  const id=randomUUID().slice(0,8), oldEmail=`old-${id}@example.test`, newEmail=`new-${id}@example.test`;
  const legacy=await call('/api/auth/register',{email:oldEmail,firstName:'Old',username:`old_${id}`,password:'old-password-123'});
  assert.equal(legacy.status,201);
  const oldCookie=cookie(legacy), oldUser=(await legacy.json()).user;
  Object.assign(process.env,{EMAIL_OTP_ONLY:'1',EMAIL_OTP_SECRET:'local-fixture-with-at-least-32-characters',BREVO_API_KEY:'fixture-key',BREVO_FROM_EMAIL:'sender@example.test',WEB_ORIGIN:base});
  assert.equal((await call('/api/auth/login',{identity:oldEmail,password:'old-password-123'})).status,403);
  const flow='/api/auth/email';
  assert.equal((await call(flow+'/start',{email:oldEmail},{Origin:'https://different.example.test'})).status,403);
  const request=await call(flow+'/start',{email:oldEmail.toUpperCase()});
  assert.equal(request.status,201);
  const {attemptId}=await request.json();
  const code=mail.get(oldEmail);
  assert.equal(typeof code,'string');
  assert.equal((await call(flow+'/start',{email:oldEmail})).status,429);
  assert.equal((await call(flow+'/mobile/verify',{attemptId,code})).status,401);
  const wrong=code==='000000'?'000001':'000000';
  assert.equal((await call(flow+'/verify',{attemptId,code:wrong})).status,401);
  const duplicate=await Promise.all([call(flow+'/verify',{attemptId,code}),call(flow+'/verify',{attemptId,code})]);
  assert.deepEqual(duplicate.map(x=>x.status).sort(),[201,401]);
  const verified=duplicate.find(x=>x.status===201);
  assert.equal((await verified.json()).user.id,oldUser.id);
  assert.equal((await call('/api/auth/me',undefined,{Cookie:oldCookie})).status,401);
  assert.equal((await call('/api/auth/me',undefined,{Cookie:cookie(verified)})).status,200);

  const native=await call(flow+'/mobile/start',{email:newEmail});
  assert.equal(native.status,201);
  const nativeId=(await native.json()).attemptId;
  const session=await call(flow+'/mobile/verify',{attemptId:nativeId,code:mail.get(newEmail)});
  assert.equal(session.status,201);
  const signed=await session.json();
  assert.equal(signed.user.email,newEmail);
  assert.equal((await call('/api/auth/me',undefined,{Authorization:`Bearer ${signed.token}`})).status,200);
  assert.equal((await prisma.user.findUnique({where:{email:newEmail}})).passwordHash,null);

  const expiredEmail=`expired-${id}@example.test`;
  const end=await call(flow+'/start',{email:expiredEmail});
  const expiredId=(await end.json()).attemptId;
  await prisma.emailOtpAttempt.updateMany({where:{email:expiredEmail},data:{expiresAt:new Date(0)}});
  assert.equal((await call(flow+'/verify',{attemptId:expiredId,code:mail.get(expiredEmail)})).status,401);
  const lockedEmail=`locked-${id}@example.test`;
  const lockedId=(await (await call(flow+'/start',{email:lockedEmail})).json()).attemptId;
  const lockedCode=mail.get(lockedEmail);
  for(let i=0;i<5;i++)assert.equal((await call(flow+'/verify',{attemptId:lockedId,code:lockedCode==='999999'?'888888':'999999'})).status,401);
  assert.equal((await call(flow+'/verify',{attemptId:lockedId,code:lockedCode})).status,401);
});
