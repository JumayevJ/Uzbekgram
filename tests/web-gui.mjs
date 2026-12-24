import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':chromium.executablePath()),headless:true});
const base=process.env.UZBEKGRAM_WEB_URL||'http://localhost:3000';
await mkdir('web-evidence',{recursive:true});
try {for(const width of (process.env.GUI_WIDTH ? [Number(process.env.GUI_WIDTH)] : [320,390,768,1440]))for(const theme of ['light','dark']){
 const context=await browser.newContext({viewport:{width,height:width===1440?900:844}});
 await context.addInitScript(t=>localStorage.setItem('uzbekgram-theme',t),theme);
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 let user={id:'me',username:'sinov',firstName:'Sinov',lastName:'Foydalanuvchi',bio:'',email:'test@example.test'};
 const peer={...user,id:'peer',username:'aziza',firstName:'Aziza',lastName:'Abdullayeva — juda uzun ism'};
 let groupCreated=false,channelCreated=false,privacyContent='',pendingInvite=false;
 const msg={id:'m1',clientId:'c1',conversationId:'chat1',senderId:'peer',content:'Assalomu alaykum! Bugungi uchrashuv soat nechada boshlanadi?',createdAt:new Date().toISOString(),reactions:[],receipts:[],deletedAt:null,editedAt:null};
 await page.route('**/api/**',async r=>{
 const path=new URL(r.request().url()).pathname;let json=[];let status=200;
 if(path==='/api/auth/me')json={user};
 if(path==='/api/conversations')json=[{id:'chat1',type:'DIRECT',name:null,description:'',createdById:null,memberCount:2,isOwner:false,members:[user,peer],peer,unreadCount:153,lastMessage:msg},{id:'chat2',type:'DIRECT',name:null,description:'',createdById:null,memberCount:2,isOwner:false,members:[user,{...peer,id:'other'}],peer:{...peer,id:'other',firstName:'Bekzod'},unreadCount:0,lastMessage:null},...(groupCreated?[{id:'group1',type:'GROUP',name:'Sinov guruhi',description:'',createdById:user.id,memberCount:2,isOwner:true,members:[user,peer],peer,unreadCount:0,lastMessage:null}]:[]),...(channelCreated?[{id:'channel1',type:'CHANNEL',name:'Mahalla xabarlari',description:'Yangiliklar',createdById:user.id,memberCount:2,isOwner:true,members:[user,peer],peer,unreadCount:0,lastMessage:null}]:[])];
 if(path==='/api/groups'&&r.request().method()==='POST'){groupCreated=true;json={id:'group1'};}
 if(path==='/api/channels'&&r.request().method()==='POST'){channelCreated=true;json={id:'channel1'};}
 if(path==='/api/channels'&&r.request().method()==='GET')json=channelCreated?[{id:'channel1',name:'Mahalla xabarlari',description:'Yangiliklar',createdById:user.id,memberCount:2,messageCount:0,isMember:true,creator:user}]:[];
 if(path.includes('/messages'))json={messages:[msg],nextCursor:null};
 if(path==='/api/users/search')json=[peer];
 if(path==='/api/spaces/search'&&new URL(r.request().url()).searchParams.get('q')==='group_test')json=[{id:'public1',type:'GROUP',name:'Sinov ochiq guruhi',username:'group_test',description:'Sinov tavsifi'}];
 if(path==='/api/group-invites')json=pendingInvite?[{id:'invite1',conversation:{name:'Taklif guruhi',description:'',creator:{username:'aziza',firstName:'Aziza',lastName:''}}}]:[];
 if(path==='/api/group-invites/invite1/respond'&&r.request().method()==='POST'){pendingInvite=false;json={accepted:true,conversationId:'group1'};}
 if(path==='/api/spaces/group1'&&r.request().method()==='PATCH')json={id:'group1',isPublic:true,username:'group_test'};
 if(path==='/api/users/me'){user={...user,...r.request().postDataJSON()};json=user;}
 if(path==='/api/admin/privacy-notice'&&r.request().method()==='PATCH')privacyContent=r.request().postDataJSON().content.trim();
 if(path==='/api/admin/privacy-notice'||path==='/api/privacy-notice')json={content:privacyContent,updatedAt:null};
 if(path.endsWith('/start'))json={attemptId:'fixture',resendAfter:1};
 if(path.endsWith('/verify')){status=401;json={message:'Kod noto‘g‘ri.'};}
 await r.fulfill({status,json});
 });
 await page.goto(base+'/login',{waitUntil:'domcontentloaded',timeout:60000});await page.getByLabel('Email manzili').fill('test@example.test');await page.getByRole('button',{name:'Kod yuborish'}).click();await page.getByLabel('Kirish kodi').fill('123456');await page.getByRole('button',{name:'Tasdiqlash',exact:true}).click();await page.getByRole('alert').filter({hasText:'Kod noto‘g‘ri.'}).waitFor();
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 if(process.env.GUI_SCREENSHOTS==='1')await page.screenshot({path:`web-evidence/login-${width}-${theme}.png`});
 await page.goto(base+'/chat',{waitUntil:'domcontentloaded',timeout:60000});await page.getByRole('heading',{name:'Suhbatlar',exact:true}).waitFor();
 assert(await page.locator('.messenger').evaluate((e,t)=>e.classList.contains('theme-'+t),theme));
 if(width===390&&theme==='light'){
  await page.getByLabel('Menyu').click();assert.equal(await page.locator('.snow-layer').count(),0);
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Qor yog‘ishini yoqish'}).click();
  assert.equal(await page.locator('.snow-layer').count(),1);assert.equal(await page.locator('.snow-bank').count(),1);
  await page.getByLabel('Menyu').click();await page.keyboard.press('Escape');assert.equal(await page.locator('.snow-layer').count(),1);
  await page.reload({waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'Qor yog‘ishini o‘chirish'}).click();
  assert.equal(await page.locator('.snow-layer').count(),0);
  assert.equal(await page.evaluate(()=>localStorage.getItem('uzbekgram-winter-snow')),'off');
 }
 await page.getByRole('button',{name:/O‘qilmagan/}).click();assert.equal(await page.locator('.conversation-item').count(),1);
 await page.getByRole('button',{name:'Barchasi',exact:true}).click();assert.equal(await page.locator('.conversation-item').count(),2);
 await page.getByRole('button',{name:'Yangi suhbat',exact:true}).click();assert(await page.getByLabel('Foydalanuvchilarni qidirish').evaluate(e=>e===document.activeElement));
 await page.getByLabel('Foydalanuvchilarni qidirish').fill('aziza');await page.locator('.conversation-item').filter({hasText:'@aziza'}).waitFor();await page.getByLabel('Qidiruvni tozalash').click();
 if(width===390&&theme==='light'){
  await page.getByRole('button',{name:'Kanallar',exact:true}).click();
  await page.getByLabel('Foydalanuvchilarni qidirish').fill('aziza');
  await page.locator('.conversation-item').filter({hasText:'@aziza'}).waitFor();
  await page.getByLabel('Qidiruvni tozalash').click();
  await page.getByRole('button',{name:'Shaxsiy',exact:true}).click();
  await page.getByLabel('Foydalanuvchilarni qidirish').fill('group_test');await page.getByRole('button',{name:/Sinov ochiq guruhi/}).click();
  const preview=page.getByRole('dialog',{name:'Guruh yoki kanal haqida'});await preview.waitFor();await preview.getByText('Sinov tavsifi').waitFor();
  await preview.getByRole('button',{name:'Yopish'}).click();await page.getByLabel('Qidiruvni tozalash').click();
 }
 if(width===1440){await page.keyboard.press('Control+k');await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Foydalanuvchilarni qidirish');}
 if(process.env.GUI_SCREENSHOTS==='1')await page.screenshot({path:`web-evidence/inbox-${width}-${theme}.png`});
 await page.getByRole('button',{name:'Mening profilim',exact:true}).click();await page.getByRole('dialog').waitFor();await page.getByLabel('Ism',{exact:true}).fill('Yangilangan');await page.getByLabel(/Onlayn holatim va oxirgi faolligimni/).check();await page.getByRole('button',{name:'O‘zgarishlarni saqlash'}).click();await page.getByRole('status').filter({hasText:'Profil saqlandi'}).waitFor();assert.equal(user.firstName,'Yangilangan');assert.equal(user.showActivity,true);
 await page.getByRole('button',{name:'Mening profilim',exact:true}).click();await page.setViewportSize({width,height:400});await page.getByRole('button',{name:'O‘zgarishlarni saqlash'}).scrollIntoViewIfNeeded();if(process.env.GUI_SCREENSHOTS==='1')await page.screenshot({path:`web-evidence/profile-${width}-${theme}.png`});await page.keyboard.press('Escape');assert.equal(await page.getByRole('dialog').count(),0);await page.setViewportSize({width,height:width===1440?900:844});
 await page.locator('.conversation-item').first().click();await page.getByLabel('Xabar matni').waitFor();await page.getByLabel('Xabar amallari',{exact:true}).click();await page.getByRole('button',{name:'Javob berish',exact:true}).click();await page.getByLabel('Xabar matni').fill('Soat 15:00 da.');assert.equal(await page.locator('.composer-context').count(),1);assert(await page.getByRole('button',{name:'Xabar yuborish',exact:true}).isDisabled());
 if(width===390&&theme==='light'){
  await page.getByLabel('Chatlar ro‘yxatiga qaytish').click();await page.getByLabel('Menyu').click();await page.getByRole('button',{name:'Guruh yaratish',exact:true}).click();await page.getByLabel('Guruh nomi').fill('Sinov guruhi');await page.getByLabel('A’zolarni qidirish').fill('aziza');await page.locator('.community-user-result').waitFor();await page.locator('.community-user-result').click();await page.getByRole('button',{name:'Guruh yaratish',exact:true}).click();await page.locator('.chat-contact strong').filter({hasText:'Sinov guruhi'}).waitFor()
  await page.getByLabel('Suhbat amallari').click();await page.getByRole('button',{name:'Sozlamalar',exact:true}).click();await page.getByLabel('Ommaviy ko‘rinish').check();await page.getByRole('dialog',{name:'Guruh yoki kanal sozlamalari'}).getByLabel('Username',{exact:true}).fill('group_test');await page.getByRole('button',{name:'Saqlash',exact:true}).click();await page.getByRole('status').filter({hasText:'sozlamalari saqlandi'}).waitFor();
  await page.getByLabel('Chatlar ro‘yxatiga qaytish').click();await page.getByLabel('Menyu').click();await page.getByRole('button',{name:'Kanal yaratish',exact:true}).click();await page.getByLabel('Kanal nomi').fill('Mahalla xabarlari');await page.getByPlaceholder('Kanal mavzusi').fill('Yangiliklar');await page.getByRole('button',{name:'Kanal yaratish',exact:true}).click();await page.locator('.chat-contact strong').filter({hasText:'Mahalla xabarlari'}).waitFor();await page.getByRole('button',{name:'Kanalga post yuborish',exact:true}).waitFor();
  pendingInvite=true;await page.goto(base+'/chat');await page.getByRole('button',{name:/Guruh va kanal takliflari/}).click();await page.getByRole('button',{name:'Qabul qilish'}).click();await page.getByRole('status').filter({hasText:'Guruhga qo‘shildingiz'}).waitFor();assert.equal(pendingInvite,false);
  await page.goto(base+'/admin');await page.getByRole('button',{name:'Maxfiylik matni'}).click();
  await page.getByLabel('Foydalanuvchilarga ko‘rinadigan izoh').fill('Sinov izohi');
  await page.getByRole('button',{name:'Ko‘rib chiqish'}).click();await page.getByText('Sinov izohi',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Saqlash',exact:true}).click();await page.getByRole('status').filter({hasText:'Maxfiylik matni saqlandi'}).waitFor();
  await page.goto(base+'/privacy');await page.getByText('Sinov izohi',{exact:true}).waitFor();
 }
 if(process.env.GUI_SCREENSHOTS==='1')await page.screenshot({path:`web-evidence/chat-${width}-${theme}.png`});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);
 await context.close();console.log(`PASS ${width} ${theme}: OTP error, filter, search, profile save/Escape, reply, offline send, no overflow/errors`);
}}finally{await browser.close();}
