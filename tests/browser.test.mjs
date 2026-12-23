import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';

test('desktop and mobile: two independent browser users exchange, react, search, reply, edit and delete', {timeout:60000,skip:process.env.UZBEKGRAM_BROWSER_TEST !== '1'}, async t => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined, headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  t.after(()=>browser.close());
  const suffix=randomUUID().replaceAll('-','').slice(0,8);
  const base=process.env.UZBEKGRAM_WEB_URL || 'http://localhost:3000';
  const api=process.env.UZBEKGRAM_API_URL || 'http://localhost:4000';
  const users=await Promise.all(['a','b'].map(async (letter,i)=>{
    const context=await browser.newContext({viewport:i?{width:390,height:844}:{width:1280,height:820}});
    const page=await context.newPage();
    const username='browser_'+letter+'_'+suffix;
    const account=await fetch(api+'/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({firstName:'Browser '+letter,username,email:username+'@example.test',password:'Browser-test-password-123'})});
    assert.equal(account.status,201);
    const sid=account.headers.getSetCookie()[0].split(';')[0].split('=')[1];
    await context.addCookies([{name:'uzbekgram_sid',value:sid,url:api,httpOnly:true,sameSite:'Lax'}]);
    await page.goto(base+'/chat');
    await page.getByLabel('Foydalanuvchilarni qidirish').waitFor();
    return {page,username};
  }));
  const [a,b]=users;
  async function open(from,to) {
    await from.page.getByLabel('Foydalanuvchilarni qidirish').fill(to.username);
    await from.page.getByRole('button',{name:new RegExp('@'+to.username)}).click();
    await from.page.getByLabel('Xabar matni').waitFor();
  }
  await open(a,b);
  await a.page.getByLabel('Xabar matni').fill('Browser hello');
  await a.page.getByRole('button',{name:'Xabar yuborish'}).click();
  await b.page.getByRole('button',{name:/Browser a/}).click();
  await b.page.locator('.message-text').filter({hasText:'Browser hello'}).waitFor();
  await b.page.locator('.message-bubble').filter({has: b.page.getByRole('button',{name:'Reaksiya qo‘shish',includeHidden:true})}).locator('summary').click();
  await b.page.getByRole('button',{name:'Reaksiya qo‘shish'}).click();
  await b.page.getByRole('button',{name:'Tanlash 👍'}).click();
  await a.page.getByRole('button',{name:'Reaksiya 👍'}).waitFor();
  await b.page.getByRole('button',{name:'Xabarlarni qidirish'}).click();
  await b.page.getByLabel('Xabar ichidan qidirish').fill('BROWSER HELLO');
  await b.page.locator('.message-search-result').filter({hasText:'Browser hello'}).waitFor();
  await b.page.getByRole('button',{name:'Xabar qidiruvini yopish'}).click();
  await b.page.locator('.message-bubble').filter({has: b.page.getByRole('button',{name:'Javob berish',includeHidden:true})}).locator('summary').click();
  await b.page.getByRole('button',{name:'Javob berish'}).click();
  await b.page.getByLabel('Xabar matni').fill('Browser reply');
  await b.page.getByRole('button',{name:'Xabar yuborish'}).click();
  await a.page.locator('.message-text').filter({hasText:'Browser reply'}).waitFor();
  await a.page.locator('.message-bubble').filter({has: a.page.getByRole('button',{name:'Tahrirlash',includeHidden:true})}).locator('summary').click();
  await a.page.getByRole('button',{name:'Tahrirlash'}).click();
  await a.page.getByLabel('Xabar matni').fill('Browser edited');
  await a.page.getByRole('button',{name:'Xabar yuborish'}).click();
  await b.page.locator('.message-text').filter({hasText:'Browser edited'}).waitFor();
  a.page.once('dialog',d=>d.accept());
  await a.page.locator('.message-bubble').filter({has: a.page.getByRole('button',{name:'O‘chirish',includeHidden:true})}).locator('summary').click();
  await a.page.getByRole('button',{name:'O‘chirish'}).click();
  await b.page.locator('.message-text.deleted-message').waitFor();
  assert.equal(await b.page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth), true);
  await b.page.reload();
  await b.page.getByRole('button',{name:/Browser a/}).click();
  await b.page.locator('.message-text.deleted-message').waitFor();
});

test('mobile login and registration share an accessible email and six-digit code flow', {timeout:30000,skip:process.env.UZBEKGRAM_BROWSER_TEST !== '1'},async t=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:390,height:844}});
  const page=await context.newPage();
  const base=process.env.UZBEKGRAM_WEB_URL||'http://localhost:3000';
  let submitted;
  await page.route('**/api/auth/email/**',async route=>{
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':base,'access-control-allow-credentials':'true','access-control-allow-headers':'content-type','access-control-allow-methods':'POST'}});
    const body=route.request().postDataJSON();
    const headers={'access-control-allow-origin':base,'access-control-allow-credentials':'true'};
    if(route.request().url().endsWith('/start')){
      assert.equal(body.email,'person@example.test');
      return route.fulfill({status:201,headers,json:{attemptId:'fixture',resendAfter:60}});
    }
    submitted=body;
    return route.fulfill({status:401,headers,json:{message:'Kod noto‘g‘ri yoki muddati tugagan.'}});
  });
  await page.goto(base+'/login');
  assert.equal(await page.getByLabel('Email manzili').count(),1);
  await page.goto(base+'/register');
  if(process.env.UZBEKGRAM_CAPTURE_DIR){
    await page.screenshot({path:join(process.env.UZBEKGRAM_CAPTURE_DIR,'uzbekgram-email-mobile.png')});
    const desktop=await browser.newPage({viewport:{width:1280,height:820}});
    await desktop.goto(base+'/login');
    await desktop.screenshot({path:join(process.env.UZBEKGRAM_CAPTURE_DIR,'uzbekgram-email-desktop.png')});
    await desktop.close();
  }
  await page.getByLabel('Email manzili').fill('person@example.test');
  await page.getByRole('button',{name:'Kod yuborish'}).click();
  await page.getByRole('heading',{name:'Emailingizni tekshiring'}).waitFor();
  await page.getByLabel('Kirish kodi').fill('034567');
  await page.getByRole('button',{name:'Tasdiqlash'}).click();
  await page.getByRole('alert').filter({hasText:'Kod noto‘g‘ri'}).waitFor();
  assert.deepEqual(submitted,{attemptId:'fixture',code:'034567'});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.getByRole('button',{name:'Emailni o‘zgartirish'}).click();
  await page.getByLabel('Email manzili').waitFor();
});
