import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';

// Read-only verification of deployed assets and public routes. No OTP is sent.
const base = process.env.UZBEKGRAM_HOSTED_URL;
assert(base && new URL(base).protocol === 'https:', 'Set UZBEKGRAM_HOSTED_URL to the deployed HTTPS origin');
const browser = await chromium.launch({
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
  headless: true,
});
await mkdir('web-evidence/hosted', { recursive: true });
try {
  const context = await browser.newContext();
  const ready = await context.request.get(`${base}/api/ready`);
  assert.equal(ready.status(), 200);
  assert.deepEqual(await ready.json(), { ok: true });
  const me = await context.request.get(`${base}/api/auth/me`);
  assert.equal(me.status(), 401);
  const conversations = await context.request.get(`${base}/api/conversations`);
  assert.equal(conversations.status(), 401);
  const brand = await context.request.get(`${base}/brand.png`);
  assert.equal(brand.status(), 200);
  assert.match(brand.headers()['content-type'], /image\/png/);
  console.log('PASS: readiness, public logo, unauthenticated API rejection');
  await context.close();

  for (const width of [320, 390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    // Guard this smoke check against accidental production writes.
    await page.route('**/*', route => {
      if (['GET', 'HEAD', 'OPTIONS'].includes(route.request().method())) return route.continue();
      errors.push(`Unexpected write: ${route.request().method()}`);
      return route.abort();
    });
    const response = await page.goto(`${base}/login`, { waitUntil: 'networkidle', timeout: 60000 });
    assert.equal(response.status(), 200);
    await page.getByRole('heading', { name: 'Email orqali kirish', exact: true }).waitFor();
    assert.equal(await page.locator('.auth-story').count(), 1);
    assert(await page.locator('img[src="/brand.png"]').evaluate(image => image.complete && image.naturalWidth > 0));
    await page.getByRole('button', { name: 'Mavzuni almashtirish' }).click();
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
    await page.reload({waitUntil:'networkidle'});
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
    await page.getByRole('button', { name: 'Mavzuni almashtirish' }).click();
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
    const email = page.getByLabel('Email manzili');
    await email.focus();
    await page.keyboard.press('Tab');
    assert(await page.getByRole('button', { name: 'Kod yuborish' }).evaluate(button => button === document.activeElement));
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (process.env.GUI_SCREENSHOTS === '1') await page.screenshot({ path: `web-evidence/hosted/login-${width}.png`, fullPage: true });
    await page.setViewportSize({ width, height: 400 });
    await email.scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: 'Kod yuborish' }).scrollIntoViewIfNeeded();
    const bounds = await page.getByRole('button', { name: 'Kod yuborish' }).boundingBox();
    assert(bounds && bounds.y >= 0 && bounds.y + bounds.height <= 400);
    await page.goto(`${base}/register`, { waitUntil: 'networkidle' });
    await page.getByLabel('Email manzili').waitFor();
    await page.goto(`${base}/chat`);
    await page.waitForURL('**/login', { timeout: 30000 });
    assert.deepEqual(errors, []);
    console.log(`PASS ${width}px: live login/register, logo, keyboard focus, short viewport, protected chat redirect, no overflow/runtime errors`);
    await page.close();
  }
} finally {
  await browser.close();
}
