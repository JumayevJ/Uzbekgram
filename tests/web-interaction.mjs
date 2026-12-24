import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const base = process.env.UZBEKGRAM_WEB_URL || 'http://localhost:3012';
assert(['localhost','127.0.0.1'].includes(new URL(base).hostname), 'This fixture test only runs locally');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || (process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':chromium.executablePath()), headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  let user = { id:'me', username:'sinov', firstName:'Sinov', lastName:'Hisob', bio:'', email:'test@example.test' };
  const peer = { ...user, id:'peer', username:'aziza', firstName:'Aziza' };
  const message = (id, content, senderId='peer') => ({ id, clientId:id, content, senderId, conversationId:'chat1', createdAt:'2026-12-23T10:00:00Z', reactions:[], receipts:[], deletedAt:null, editedAt:null });
  let messages = Array.from({length:60},(_,i)=>message('m'+i, `Avvalgi xabar ${i}. Suhbat tarixidagi matn.`));
  let socket;
  const sendAttempts = [];
  await page.routeWebSocket('**/socket.io/**', ws => {
    socket = ws;
    ws.send('0'+JSON.stringify({sid:'fixture',upgrades:[],pingInterval:120000,pingTimeout:120000}));
    ws.onMessage(raw => {
      const data = String(raw);
      if (data.startsWith('40/chat,')) ws.send('40/chat,{"sid":"fixture"}');
      const event = data.match(/^42\/chat,(\d*)(\[.*\])$/);
      if (!event) return;
      const [name, body] = JSON.parse(event[2]);
      if (name === 'message:send') {
        sendAttempts.push(body.clientId);
        if (body.content === 'Qayta urinish sinovi' && sendAttempts.filter(id => id === body.clientId).length === 1) {
          if (event[1]) ws.send('43/chat,'+event[1]+JSON.stringify([{ok:false,error:'Sinov xatosi'}]));
          return;
        }
        const sent = {...message('sent-'+messages.length,body.content,'me'),clientId:body.clientId,replyToId:body.replyToId};
        messages.push(sent);
        ws.send('42/chat,'+JSON.stringify(['message:new',sent]));
        if (event[1]) ws.send('43/chat,'+event[1]+JSON.stringify([{ok:true,message:sent}]));
      }
    });
  });
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    let json = [];
    if(path==='/api/auth/email/start') json={attemptId:'fixture',resendAfter:60};
    if(path==='/api/auth/email/verify'||path==='/api/auth/me') json={user};
    if(path==='/api/users/search') json=[peer];
    if(path==='/api/users/profile/aziza') json={...peer,createdAt:'2026-01-01T00:00:00Z'};
    if(path==='/api/conversations/direct') json={id:'chat1'};
    if(path==='/api/conversations') json=[{id:'chat1',type:'DIRECT',peer,unreadCount:1,lastMessage:messages.at(-1)}];
    if(path.includes('/messages')) json={messages:[...messages],nextCursor:null};
    if(path==='/api/users/me'){user={...user,...route.request().postDataJSON()};json=user;}
    await route.fulfill({json});
  });
  await page.goto(base+'/login',{waitUntil:'domcontentloaded'});
  await page.getByLabel('Email manzili').fill('test@example.test');
  await page.getByRole('button',{name:'Kod yuborish'}).click();
  await page.getByLabel('Kirish kodi').fill('123456');
  await page.getByRole('button',{name:'Tasdiqlash',exact:true}).click();
  await page.waitForURL('**/chat');
  await page.getByLabel('Foydalanuvchilarni qidirish').fill('aziza');
  await page.locator('.conversation-item').filter({hasText:'@aziza'}).click();
  await page.getByRole('button',{name:'Xabar yozish'}).click();
  await page.locator('.message-text').last().waitFor();
  const input = page.getByLabel('Xabar matni');
  const initialHeight = (await input.boundingBox()).height;
  await input.fill('Birinchi qator\nIkkinchi qator\nUchinchi qator\nTo‘rtinchi qator');
  assert((await input.boundingBox()).height > initialHeight);
  await input.fill('Yangi sinov xabari');
  await page.getByRole('button',{name:'Xabar yuborish',exact:true}).click();
  await page.locator('.message-text').filter({hasText:'Yangi sinov xabari'}).waitFor();
  assert(messages.some(m=>m.content==='Yangi sinov xabari'&&m.senderId==='me'));
  const area = page.locator('.messages-area');
  await area.evaluate(el=>el.scrollTop=150);
  await page.getByRole('button',{name:'Oxirgi xabarlar'}).waitFor();
  const before = await area.evaluate(el=>el.scrollTop);
  const incoming = message('new-incoming','Yangi kelgan xabar');messages.push(incoming);
  socket.send('42/chat,'+JSON.stringify(['message:new',incoming]));
  await page.locator('.message-text').filter({hasText:incoming.content}).waitFor({state:'attached'});
  // Wait for the render and scroll effect, not an arbitrary timing delay.
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert(Math.abs(await area.evaluate(el=>el.scrollTop)-before)<5,'Incoming message must preserve the reading position');
  await page.getByRole('button',{name:'Oxirgi xabarlar'}).click();
  assert(await area.evaluate(el=>el.scrollHeight-el.scrollTop-el.clientHeight<100));
  const bubble=page.locator('.message-bubble').filter({hasText:incoming.content});
  await bubble.locator('summary').click();
  await bubble.getByRole('button',{name:'Javob berish',exact:true}).click();
  await input.fill('Javob sinovi');
  await page.getByRole('button',{name:'Xabar yuborish',exact:true}).click();
  await page.locator('.message-text').filter({hasText:'Javob sinovi'}).waitFor();
  assert.equal(messages.at(-1).replyToId,incoming.id);
  await input.fill('Qayta urinish sinovi');
  await page.getByRole('button',{name:'Xabar yuborish',exact:true}).click();
  await page.getByRole('button',{name:'Qayta yuborish'}).click();
  await page.locator('.message-text').filter({hasText:'Qayta urinish sinovi'}).waitFor();
  assert.equal(sendAttempts.at(-1),sendAttempts.at(-2),'Retry must reuse the idempotency key');
  await input.fill('Saqlanadigan qoralama');
  await page.getByRole('button',{name:'Chatlar ro‘yxatiga qaytish'}).click();
  await page.locator('.conversation-item').filter({hasText:'Aziza'}).click();
  assert.equal(await input.inputValue(),'Saqlanadigan qoralama');
  await page.getByRole('button',{name:'Chatlar ro‘yxatiga qaytish'}).click();
  await page.getByRole('button',{name:'Menyu',exact:true}).click();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.dropdown-menu').count(),0);
  assert(await page.getByRole('button',{name:'Menyu',exact:true}).evaluate(el=>el===document.activeElement));
  await page.getByRole('button',{name:'Mening profilim',exact:true}).click();
  await page.getByLabel('Ism',{exact:true}).fill('Yangi ism');
  await page.getByRole('button',{name:'O‘zgarishlarni saqlash'}).click();
  await page.getByRole('status').filter({hasText:'Profil saqlandi'}).waitFor();
  assert.equal(user.firstName,'Yangi ism');
  assert.deepEqual(errors,[]);
  console.log('PASS: fixture OTP → discovery → socket send → reply → profile; multiline composer, preserved reading position, jump button and menu Escape');
} finally { await browser.close(); }
