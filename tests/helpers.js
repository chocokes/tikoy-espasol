const { test: base, expect } = require('@playwright/test');
// Every test fails on an uncaught error, a console error or the crash screen.
const test = base.extend({
  allowErrors: [false, { option: true }],
  firstLaunch: [false, { option: true }], // true shows the 10-second welcome screen
  page: async ({ page, allowErrors, firstLaunch }, use) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    // Live only: Netlify's free plan injects a badge script, and the app's CSP blocks its inline part; it also cannot load offline.
    const badge = m => process.env.BASE_URL && (m.text().startsWith('Executing inline script violates') || m.location().url.includes('/.netlify/scripts/hud'));
    page.on('console', m => m.type() === 'error' && !badge(m) && errors.push(m.text()));
    await page.addInitScript(() => { window.prints = []; window.print = () => window.prints.push(document.title); });
    if (!firstLaunch) await page.addInitScript(() => { try { localStorage.setItem('tikoyEspasol_introSeen_v1', 'test'); } catch {} });
    await use(page);
    if (!allowErrors) expect(errors).toEqual([]);
    if (!page.isClosed()) await expect(page.getByText('Something went wrong')).toHaveCount(0);
  },
});
const DB = 'tikoy-espasol-pos';
const open = async (page, url = '/') => { await page.goto(url); await page.locator('h1').first().waitFor(); };
const readDb = (page, store) => page.evaluate(([db, s]) => new Promise((ok, no) => { const o = indexedDB.open(db); o.onerror = no; o.onsuccess = () => { const q = o.result.transaction(s).objectStore(s).getAll(); q.onsuccess = () => { o.result.close(); ok(q.result); }; }; }), [DB, store]);
const writeDb = (page, rows) => page.evaluate(([db, rows]) => new Promise((ok, no) => { const o = indexedDB.open(db); o.onerror = no; o.onsuccess = () => { const t = o.result.transaction(['products', 'orders', 'meta'], 'readwrite'); for (const [s, v, k] of rows) k ? t.objectStore(s).put(v, k) : t.objectStore(s).put(v); t.oncomplete = () => { o.result.close(); ok(); }; t.onerror = no; }; }), [DB, rows]);
const product = (id, name, pesos) => ({ id, name, priceCentavos: Math.round(pesos * 100), createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' });
const order = (n, lines, extra = {}) => { const l = lines.map(([name, pesos, quantity]) => { const priceCentavos = Math.round(pesos * 100); return { name, priceCentavos, quantity, costCentavos: priceCentavos * quantity }; }); return { id: 'o' + n, orderNumber: 'TE-' + String(n).padStart(5, '0'), customerName: 'Maria Santos', customerAddress: '', lines: l, totalCentavos: l.reduce((a, b) => a + b.costCentavos, 0), status: 'completed', createdAt: '2026-12-20T06:05:00.000Z', ...extra }; };
const seed = async (page, products = [], orders = [], extra = []) => { await open(page); await writeDb(page, [...products.map(p => ['products', p]), ...orders.map(o => ['orders', o]), ...extra]); await page.reload(); await page.locator('h1').first().waitFor(); };
const nav = async (page, href) => { await page.locator(`a[href="${href}"]:visible`).first().click(); await expect(page).toHaveURL(new RegExp(href.replace('/', '\\/') + '$')); };
const addProduct = async (page, name, price) => { await page.getByRole('button', { name: /^Add (product|your first product)$/ }).first().click(); await page.getByLabel('Item name').fill(name); await page.getByLabel('Price per item').fill(price); await page.locator('dialog button[type=submit]').click(); };
const pick = (page, name) => page.getByRole('button', { name: new RegExp('^Add ' + name + ', ₱') }).click();
const qty = async (page, name, n) => { const i = page.getByLabel('Quantity of ' + name); await i.fill(String(n)); await i.blur(); };
const total = page => page.getByTestId('order-total');
const review = page => page.locator('button:visible', { hasText: 'Review order' }).click();
const save = async page => { await review(page); await page.getByRole('button', { name: 'Save order' }).click(); await expect(page.locator('dialog h2')).toHaveText(/^Order [A-Z]{8} saved$/); };
module.exports = { test, expect, open, readDb, writeDb, product, order, seed, nav, addProduct, pick, qty, total, review, save };
