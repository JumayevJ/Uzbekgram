import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { randomUUID } from 'node:crypto';

test('desktop and mobile: two independent browser users exchange, react, search, reply, edit and delete', {timeout:60000,skip:process.env.UZBEKGRAM_BROWSER_TEST !== '1'}, async t => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined, headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  t.after(()=>browser.close());
  const suffix=randomUUID().replaceAll('-','').slice(0,8);
  const base=process.env.UZBEKGRAM_WEB_URL || 'http://localhost:3000';
  const users=await Promise.all(['a','b'].map(async (letter,i)=>{
    const context=await browser.newContext({viewport:i?{width:390,height:844}:{width:1280,height:820}});
    const page=await context.newPage();
    const username='browser_'+letter+'_'+suffix;
    await page.goto(base+'/register');
    await page.getByLabel('Ism',{exact:true}).fill('Browser '+letter);
    await page.getByLabel('Username',{exact:true}).fill(username);
    await page.getByLabel('Elektron pochta').fill(username+'@example.test');
    await page.getByLabel('Parol',{exact:true}).fill('Browser-test-password-123');
    await page.getByRole('button',{name:'Hisob yaratish'}).click();
    await page.waitForURL('**/chat');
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
  await b.page.getByRole('button',{name:'Reaksiya qo‘shish'}).click();
  await b.page.getByRole('button',{name:'Tanlash 👍'}).click();
  await a.page.getByRole('button',{name:'Reaksiya 👍'}).waitFor();
  await b.page.getByRole('button',{name:'Xabarlarni qidirish'}).click();
  await b.page.getByLabel('Xabar ichidan qidirish').fill('BROWSER HELLO');
  await b.page.locator('.message-search-result').filter({hasText:'Browser hello'}).waitFor();
  await b.page.getByRole('button',{name:'Xabar qidiruvini yopish'}).click();
  await b.page.getByRole('button',{name:'Javob berish'}).click();
  await b.page.getByLabel('Xabar matni').fill('Browser reply');
  await b.page.getByRole('button',{name:'Xabar yuborish'}).click();
  await a.page.locator('.message-text').filter({hasText:'Browser reply'}).waitFor();
  await a.page.getByRole('button',{name:'Tahrirlash'}).click();
  await a.page.getByLabel('Xabar matni').fill('Browser edited');
  await a.page.getByRole('button',{name:'Xabar yuborish'}).click();
  await b.page.locator('.message-text').filter({hasText:'Browser edited'}).waitFor();
  a.page.once('dialog',d=>d.accept());
  await a.page.getByRole('button',{name:'O‘chirish'}).click();
  await b.page.locator('.message-text.deleted-message').waitFor();
  assert.equal(await b.page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth), true);
  await b.page.reload();
  await b.page.getByRole('button',{name:/Browser a/}).click();
  await b.page.locator('.message-text.deleted-message').waitFor();
});
