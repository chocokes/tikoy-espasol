// The welcome screen: once per browser, 10 seconds, then the dashboard.
const { chromium } = require('@playwright/test'); const os = require('os'), fs = require('fs'), path = require('path');
const { test, expect, readDb, product, writeDb, nav } = require('./helpers');
const KEY = 'tikoyEspasol_introSeen_v1', intro = p => p.locator('.intro');
// Notes when the welcome screen appears, starts to fade and is gone.
const watch = page => page.addInitScript(() => { const t = window.introTimes = {}; new MutationObserver(() => { const e = document.querySelector('.intro'); if (e && !t.shown) t.shown = performance.now(); if (e?.classList.contains('intro-leave') && !t.leave) t.leave = performance.now(); if (!e && t.shown && !t.gone) t.gone = performance.now(); }).observe(document, { childList: true, subtree: true, attributes: true }); });
const ready = page => expect(intro(page)).toHaveAttribute('data-image', 'ready');
test.use({ firstLaunch: true });

test('first visit: exactly 10 seconds, then the dashboard with no click', async ({ page }) => {
  await watch(page); await page.goto('/'); await ready(page); expect(await page.evaluate(k => localStorage.getItem(k), KEY)).toBeTruthy();
  await expect(page.getByRole('img', { name: /Welcome to Tikoy Espasol!/ })).toBeVisible(); 
  for (let i = 0; i < 4; i++) await page.keyboard.press('Tab'); expect(await page.evaluate(() => document.activeElement.tagName)).toBe('BODY'); await page.mouse.click(80, 120); await expect(page).toHaveURL(/\/$/); // nothing behind it can be reached
  await page.waitForFunction(() => window.introTimes.gone, null, { timeout: 15000 }); const t = await page.evaluate(() => window.introTimes);
  test.info().annotations.push({ type: 'intro ms', description: JSON.stringify({ shown: Math.round(t.leave - t.shown), fade: Math.round(t.gone - t.leave) }) });
  expect(Math.abs(t.leave - t.shown - 10000)).toBeLessThan(250); expect(t.gone - t.leave).toBeLessThan(1000);
  await expect(page.locator('h1')).toHaveText('Dashboard'); await page.locator('h1').click(); await page.keyboard.press('Shift+Tab'); expect(await page.evaluate(() => document.activeElement.tagName)).not.toBe('BODY'); await nav(page, '/products'); await nav(page, '/'); await expect(intro(page)).toHaveCount(0);
});
test('progress bar and countdown move in step', async ({ page }) => {
  await page.goto('/'); await ready(page); const at = () => page.evaluate(() => { const now = document.querySelector('.intro-stage .intro-bar i').getAnimations()[0].currentTime; const w = document.querySelector('.intro-stage .intro-bar').getBoundingClientRect(), f = document.querySelector('.intro-stage .intro-bar i').getBoundingClientRect(), c = document.querySelector('.intro-count span').getBoundingClientRect(); const n = [...document.querySelectorAll('.intro-count i')].find(i => { const r = i.getBoundingClientRect(); return r.top < c.top + c.height / 2 && r.bottom > c.top + c.height / 2; }); return { now, done: (f.right - w.left) / w.width, n: n.textContent }; });
  for (const ms of [1500, 3000]) { await page.waitForTimeout(ms); const a = await at(); expect(Math.abs(a.done - a.now / 10000)).toBeLessThan(0.04); expect(Math.abs(parseInt(a.n) - (10 - Math.floor(a.now / 1000)))).toBeLessThanOrEqual(1); }
});
test('refresh during the welcome screen goes straight to the dashboard', async ({ page }) => {
  await page.goto('/'); await ready(page); await page.waitForTimeout(1500); await watch(page); await page.reload(); await expect(page.locator('h1')).toHaveText('Dashboard'); await page.waitForTimeout(500); expect(await page.evaluate(() => window.introTimes.shown)).toBeUndefined();
});
test('refresh in normal use stays on the same page and keeps data', async ({ page }) => {
  await page.goto('/'); await ready(page); await writeDb(page, [['products', product('p1', 'Espasol', 100)]]); await watch(page);
  for (const u of ['/products', '/orders', '/sales', '/settings', '/new-order']) { await page.goto(u); const h = await page.locator('h1').textContent(); await page.reload(); await expect(page.locator('h1')).toHaveText(h); expect(new URL(page.url()).pathname).toBe(u); expect(await page.evaluate(() => window.introTimes.shown)).toBeUndefined(); }
  expect((await readDb(page, 'products')).length).toBe(1);
});
test('browser closed and reopened: no welcome screen, data still there', async ({ baseURL }) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pos-')); let c = await chromium.launchPersistentContext(dir); let p = await c.newPage(); await p.goto(baseURL); await expect(intro(p)).toHaveCount(1); await expect(p.locator('h1')).toHaveCount(1); await writeDb(p, [['products', product('p1', 'Espasol', 100)]]); await c.close();
  c = await chromium.launchPersistentContext(dir); p = await c.newPage(); await watch(p); await p.goto(baseURL); await expect(p.locator('main')).toContainText('1 product'); expect(await p.evaluate(() => window.introTimes.shown)).toBeUndefined(); await c.close(); fs.rmSync(dir, { recursive: true });
});
test('first visit through a deep link also ends on the dashboard', async ({ page }) => { await page.goto('/orders'); await ready(page); await expect(page).toHaveURL(/\/$/); await expect(page.locator('h1')).toHaveText('Dashboard'); });
test('localStorage blocked: opens the app, no crash, no repeating welcome', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } }); }); for (let i = 0; i < 2; i++) { await page.goto('/'); await expect(page.locator('h1')).toHaveText('Dashboard'); await expect(intro(page)).toHaveCount(0); }
});
test('localStorage full: opens the app', async ({ page }) => { await page.addInitScript(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; }); await page.goto('/'); await expect(page.locator('h1')).toHaveText('Dashboard'); await expect(intro(page)).toHaveCount(0); });
test.describe(() => {
  test.use({ allowErrors: true });
  test('picture cannot load: name and welcome show as text', async ({ page }) => { await page.route('**/assets/intro-*', r => r.abort()); await page.goto('/'); await expect(intro(page)).toHaveAttribute('data-image', 'failed'); await expect(page.locator('.intro-name')).toHaveText('Tikoy Espasol'); await expect(page.locator('.intro-text')).toHaveCSS('opacity', '1'); await expect(page.locator('.intro-text')).toContainText('Welcome to Tikoy Espasol!'); });
});
test('the picture is fetched once, and never again after the first launch', async ({ page }) => { const got = []; page.on('request', r => /intro-/.test(r.url()) && got.push(r.url())); await page.goto('/'); await ready(page); expect(new Set(got).size).toBe(1); got.length = 0; await page.reload(); await page.locator('h1').waitFor(); await page.waitForTimeout(500); expect(got).toEqual([]); });

const sizes = [['Small Android', 320, 640], ['Android', 360, 800], ['iPhone SE', 375, 667], ['iPhone 15', 393, 852], ['iPhone Pro Max', 430, 932], ['Tablet 7in', 600, 960], ['Tablet 10in', 800, 1280], ['iPad', 768, 1024], ['iPad Pro', 1024, 1366], ['Laptop', 1366, 768], ['Laptop 16x10', 1280, 800], ['Desktop', 1920, 1080], ['Desktop 1440p', 2560, 1440], ['4K', 3840, 2160], ['Ultrawide', 3440, 1440], ['Square', 900, 900]];
for (const [name, a, b] of sizes) for (const [w, h] of a < b ? [[a, b], [b, a]] : [[a, b]])
  test(`picture fits ${name} ${w}x${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h }); await page.goto('/'); await ready(page); await page.waitForTimeout(1000);
    const r = await page.evaluate(() => { const i = document.querySelector('.intro-stage img'), b = i.getBoundingClientRect(), box = s => { const q = document.querySelector(s).getBoundingClientRect(); return [(q.left - b.left) / b.width, (q.top - b.top) / b.height, (q.right - b.left) / b.width, (q.bottom - b.top) / b.height]; }; return { src: i.currentSrc, natural: i.naturalWidth / i.naturalHeight, shown: b.width / b.height, b: [b.left, b.top, b.right, b.bottom], W: innerWidth, H: innerHeight, scroll: document.documentElement.scrollWidth > innerWidth, bar: box('.intro-stage .intro-bar'), count: box('.intro-count') }; });
    const land = w > h; expect(r.src).toContain(land ? 'intro-landscape' : 'intro-portrait'); expect(Math.abs(r.shown / r.natural - 1)).toBeLessThan(0.005);
    expect(r.b[0]).toBeGreaterThanOrEqual(-1); expect(r.b[1]).toBeGreaterThanOrEqual(-1); expect(r.b[2]).toBeLessThanOrEqual(r.W + 1); expect(r.b[3]).toBeLessThanOrEqual(r.H + 1); expect(r.scroll).toBe(false); expect(Math.min(r.W - (r.b[2] - r.b[0]), r.H - (r.b[3] - r.b[1]))).toBeLessThan(2); // whole picture, as large as fits
    const near = (x, y) => x.forEach((v, i) => expect(Math.abs(v - y[i])).toBeLessThan(0.004)); // over the painted bar and timer
    near(r.bar, land ? [871 / 1672, 781 / 941, 1589 / 1672, 824.5 / 941] : [135 / 1024, 1286 / 1536, 888.5 / 1024, 1337.5 / 1536]); near(r.count, land ? [1501.5 / 1672, 834 / 941, 1590.5 / 1672, 883.5 / 941] : [414.5 / 1024, 1411.5 / 1536, 609.5 / 1024, 1490 / 1536]);
  });
