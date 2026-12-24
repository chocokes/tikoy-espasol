// Emulated screen sizes in Chromium. This is not a test on physical devices.
const path = require('path'); const { test, expect, product, order, seed, nav, pick, qty, total, save, review } = require('./helpers');
const D = [ // name, width, height, touch
  ['Small Android 320', 320, 640, 1], ['Small Android 360', 360, 640, 1], ['Android 375', 375, 812, 1], ['Android 393', 393, 873, 1], ['Large Android 412', 412, 915, 1], ['Large Android 430', 430, 932, 1], ['Android tall 21x9', 360, 840, 1],
  ['iPhone SE', 375, 667, 1], ['iPhone 13-14', 390, 844, 1], ['iPhone 15', 393, 852, 1], ['iPhone Pro Max', 430, 932, 1],
  ['Android tablet 7in', 600, 960, 1], ['Android tablet 8in', 800, 1280, 1], ['Android tablet 10in', 800, 1340, 1], ['Android tablet 11in', 834, 1194, 1], ['iPad', 768, 1024, 1], ['iPad Air', 820, 1180, 1], ['iPad Pro', 1024, 1366, 1],
  ['Laptop 11in', 1366, 768], ['Laptop 13in', 1280, 800], ['Laptop 14in', 1512, 982], ['Laptop 15.6in', 1536, 864], ['Laptop 1920', 1920, 1080],
  ['Desktop 1280x720', 1280, 720], ['Desktop 1366x768', 1366, 768], ['Desktop 1440x900', 1440, 900], ['Desktop 1600x900', 1600, 900], ['Desktop 1920x1080', 1920, 1080], ['Desktop 2560x1440', 2560, 1440], ['Desktop 4K', 3840, 2160],
];
const products = [product('p1', 'Tikoy Original', 150), product('p2', 'Espasol', 100), product('p3', 'Tikoy Special', 200), product('p4', 'Extra Special Ube Halaya Tikoy with Langka and Macapuno', 99999.99)];
const orders = [order(1, [['Tikoy Original', 150, 2]]), order(2, [['Espasol', 99999.99, 9999]], { customerName: 'Maria Concepcion Teresita Magdalena Villanueva-Evangelista', customerAddress: 'Unit 1204, 88 Maharlika Highway corner Quezon Avenue, Barangay Ibabang Dupay, Lucena City', createdAt: new Date().toISOString(), orderNumber: 'WMQWMGWO', previousReference: 'TE-00002' })];
// Returns every visible layout fault on the current screen.
const audit = (page, touch) => page.evaluate(touch => {
  const out = [], W = document.documentElement.clientWidth, top = document.querySelector('dialog[open]') || document.body; const id = e => `${e.tagName} "${(e.getAttribute('aria-label') || e.textContent || e.id).trim().slice(0, 30)}"`;
  if (document.documentElement.scrollWidth > W) out.push(`page scrolls sideways ${document.documentElement.scrollWidth}>${W}`);
  const vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && !e.closest('.sr-only,#print-root,.receipt-measurer'); };
  const ctl = [...top.querySelectorAll('button,a,input,label:has(input)')].filter(vis).filter(e => !e.matches('input[type=radio]'));
  for (const e of ctl) { const r = e.getBoundingClientRect(); if (r.left < -1 || r.right > W + 1) out.push('off screen: ' + id(e)); if (touch && !e.closest('figure') && (r.height < 40 || r.width < 40)) out.push(`small target ${r.width | 0}x${r.height | 0}: ${id(e)}`); }
  for (const e of top.querySelectorAll('p,span,h1,h2,strong,dt,dd,td,th,button,a')) { if (!vis(e)) continue; const s = getComputedStyle(e); if (s.overflowX !== 'visible' && e.scrollWidth > e.clientWidth + 1 && !/line-clamp/.test(e.className)) out.push('clipped: ' + id(e)); }
  const flow = ctl.filter(e => { for (let p = e; p && p !== top; p = p.parentElement) if (/fixed|sticky/.test(getComputedStyle(p).position)) return false; return true; });
  for (let i = 0; i < flow.length; i++) for (let j = i + 1; j < flow.length; j++) { const a = flow[i], b = flow[j]; if (a.contains(b) || b.contains(a)) continue; const x = a.getBoundingClientRect(), y = b.getBoundingClientRect(); if (Math.min(x.right, y.right) - Math.max(x.left, y.left) > 2 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 2) out.push(`overlap: ${id(a)} / ${id(b)}`); }
  return out;
}, !!touch);
// WCAG AA contrast of every visible text element.
const contrast = page => page.evaluate(() => {
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); const rgba = v => { c.clearRect(0, 0, 1, 1); c.fillStyle = v; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; };
  const L = p => { const f = p.slice(0, 3).map(v => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
  const out = new Set(); for (const e of document.querySelectorAll('body *')) { if (![...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()) || !e.checkVisibility() || e.closest('.sr-only,#print-root,:disabled,svg,noscript,script')) continue; let p = e, bg = null; while (p) { const v = rgba(getComputedStyle(p).backgroundColor); if (v[3] > 250) { bg = v; break; } p = p.parentElement; } bg ||= [255, 255, 255]; const s = getComputedStyle(e), a = L(rgba(s.color)), b = L(bg), r = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), big = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.66 && +s.fontWeight >= 700); if (r < (big ? 3 : 4.5)) out.add(`${r.toFixed(2)} "${e.textContent.trim().slice(0, 30)}"`); } return [...out];
});
const shots = process.env.SHOTS_DIR; const shot = async (page, name) => { if (shots) await page.screenshot({ path: path.join(shots, name + '.png') }); };
for (const [name, w, h, touch] of D) for (const land of touch ? [0, 1] : [0]) {
  const label = `${name} ${land ? 'landscape' : touch ? 'portrait' : ''}`.trim();
  test.describe(label, () => {
    test.use({ viewport: land ? { width: h, height: w } : { width: w, height: h }, hasTouch: !!touch, isMobile: !!touch });
    test('layout of every page, light and dark', async ({ page }) => {
      await seed(page, products, orders); const faults = []; const file = label.replace(/\W+/g, '-');
      for (const theme of ['light', 'dark']) {
        if (theme === 'dark') { await nav(page, '/'); await page.getByRole('button', { name: 'Switch to dark mode' }).locator('visible=true').click(); }
        const check = async where => { await page.waitForTimeout(200); faults.push(...(await audit(page, touch)).map(f => `${theme} ${where}: ${f}`), ...(await contrast(page)).map(f => `${theme} ${where}: contrast ${f}`)); await shot(page, `${file}-${theme}-${where}`); };
        for (const u of ['/', '/new-order', '/products', '/orders', '/sales', '/settings']) { await nav(page, u); if (u === '/new-order' && theme === 'light') for (const n of ['Espasol', 'Extra Special Ube']) await page.getByRole('button', { name: new RegExp('^Add ' + n) }).click(); await check(u.slice(1) || 'dashboard'); }
        await nav(page, '/orders'); await page.getByRole('button', { name: /Preview/ }).first().click(); await check('receipt'); await page.getByRole('button', { name: 'Close' }).click();
        await nav(page, '/products'); await page.getByRole('button', { name: /Edit Espasol/ }).click(); await check('edit-product'); await page.getByRole('button', { name: 'Cancel' }).click();
      }
      expect([...new Set(faults)]).toEqual([]);
    });
    test('take an order', async ({ page }) => {
      await seed(page, products); const tap = l => touch ? l.tap() : l.click(); await nav(page, '/new-order');
      await page.getByLabel(/Customer name/).fill('Ana'); await tap(page.getByRole('button', { name: /^Add Tikoy Original,/ })); await tap(page.getByRole('button', { name: /^Add Espasol,/ })); await tap(page.getByRole('button', { name: 'One more Espasol' })); await tap(page.getByRole('button', { name: 'Remove Tikoy Original' })); await expect(total(page)).toHaveText('₱200.00');
      await save(page); await tap(page.locator('dialog').getByRole('button', { name: 'New order' }));
      await page.getByLabel(/Customer name/).fill('Ben'); await page.getByLabel(/Customer address/).fill('Lucena'); await pick(page, 'Espasol'); await qty(page, 'Espasol', 5); await save(page); await page.locator('dialog').getByRole('button', { name: 'New order' }).click();
      await nav(page, '/orders'); await page.getByLabel('Customer name or order reference').fill('ben'); await expect(page.getByTestId('order-row')).toHaveCount(1); await tap(page.getByRole('button', { name: /Preview/ })); await expect(page.getByTestId('receipt-preview')).toContainText('₱500.00');
      await tap(page.locator('dialog').getByRole('button', { name: 'Print Receipt' })); await expect.poll(() => page.evaluate(() => window.prints.length)).toBe(1);
    });
    if (touch) test('fields stay visible above an on-screen keyboard', async ({ page }) => {
      await seed(page, products); const v = page.viewportSize(); await nav(page, '/products'); await page.getByRole('button', { name: /Edit Espasol/ }).tap(); const price = page.getByLabel('Price per item'); await expect(price).toHaveAttribute('inputmode', 'decimal'); await price.tap();
      await page.setViewportSize({ width: v.width, height: Math.max(170, Math.round(v.height * (v.width > v.height ? 0.5 : 0.55))) }); await page.waitForTimeout(150); await price.evaluate(e => e.scrollIntoView({ block: 'nearest' })); await expect(price).toBeInViewport({ ratio: 0.9 });
    });
  });
}
