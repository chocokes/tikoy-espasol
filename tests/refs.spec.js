// Order references: 8 random letters, unique, permanent, and nothing in them to count.
const fs = require('fs'); const { execFileSync } = require('child_process');
const { test, expect, open, readDb, product, order, seed, nav, pick, save } = require('./helpers');
const CODE = /^[A-Z]{8}$/, one = [['Espasol', 100, 2]];
// Makes the browser's random source produce chosen codes first, to force duplicates.
const force = (page, ...codes) => page.evaluate(codes => { window.forced = codes; if (window.realRandom) return; window.realRandom = crypto.getRandomValues.bind(crypto); crypto.getRandomValues = a => { const c = a.length === 16 && window.forced.shift(); window.forcedUsed = (window.forcedUsed || 0) + !!c; return c ? (a.fill(255), a.set([...c].map(l => l.charCodeAt(0) - 65)), a) : window.realRandom(a); }; }, codes);
const sell = async (page, name) => { await nav(page, '/new-order'); await page.getByLabel(/Customer name/).fill(name); await pick(page, 'Espasol'); await save(page); await page.getByRole('button', { name: 'New order' }).click(); return (await readDb(page, 'orders')).find(o => o.customerName === name); };
const restore = async (page, data) => { await open(page, '/settings'); await page.getByLabel('Backup file').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) }); await page.getByRole('button', { name: 'Restore backup' }).click(); await expect(page.getByText(/restored\.|already here/)).toBeVisible(); return page.locator('[role=status]').innerText(); };
const backup = (orders, products = []) => ({ app: 'tikoy-espasol-pos', version: 1, exportedAt: '2026-12-20T00:00:00.000Z', settings: { orderPrefix: 'TE' }, products, orders });
const exported = async page => { await open(page, '/settings'); const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download backup' }).click()]); return JSON.parse(fs.readFileSync(await d.path())); };
const slip = async (page, info, name) => { const n = await page.evaluate(() => window.prints.length); await page.getByRole('button', { name: /^Print/ }).last().click(); await expect.poll(() => page.evaluate(() => window.prints.length)).toBe(n + 1); const f = info.outputPath(name); fs.writeFileSync(f, await page.pdf({ preferCSSPageSize: true })); return execFileSync('pdftotext', ['-layout', f, '-']).toString(); };

test('10,000 references from the shipped generator: all unique, A to Z only, every letter equally likely', async ({ page }) => {
  await open(page); const src = await page.evaluate(async () => /function newReference\(\)\{.*?return e\}/.exec(await (await fetch(document.querySelector('script[type=module]').src)).text())[0]); expect(src).toContain('crypto.getRandomValues'); expect(src).not.toMatch(/Math\.random|Date|lastSequence/);
  const codes = await page.evaluate(`(() => { ${src}; return Array.from({ length: 10000 }, newReference); })()`); expect(codes).toHaveLength(10000); expect(new Set(codes).size).toBe(10000); expect(codes.every(c => CODE.test(c))).toBe(true);
  const n = {}; for (const c of codes.join('')) n[c] = (n[c] || 0) + 1; expect(Object.keys(n)).toHaveLength(26); for (const v of Object.values(n)) expect(Math.abs(v / (80000 / 26) - 1)).toBeLessThan(0.12);
});
test('real orders get different codes, and the receipt shows nothing to count', async ({ page }, info) => {
  await seed(page, [product('p1', 'Espasol', 100)]); for (let i = 0; i < 12; i++) await sell(page, 'Buyer ' + String.fromCharCode(65 + i)); const all = await readDb(page, 'orders'); expect(new Set(all.map(o => o.orderNumber)).size).toBe(12); for (const o of all) expect(o.orderNumber).toMatch(CODE);
  await nav(page, '/orders'); const t = await slip(page, info, 'r.pdf'), o = all.find(x => t.includes(x.customerName)); expect(t).toMatch(new RegExp('Order Reference:\\s+' + o.orderNumber)); expect(t).not.toMatch(/TE-|Order Number/); expect(t).not.toContain(o.id); expect(await page.evaluate(() => window.prints.at(-1))).toBe('Receipt ' + o.orderNumber);
  // Every number on it is a price, quantity, item number, date, time or phone number.
  const left = t.replace(o.orderNumber, '').replace(/₱[\d,.]+|0916 676 0375|[A-Z][a-z]+ \d{1,2}, \d{4}|\d{1,2}:\d{2} [AP]M/g, '').match(/\d+/g); expect(left).toEqual(['1', '1']);
});
test('a duplicate is caught before saving, and another code is made', async ({ page }) => {
  await seed(page, [product('p1', 'Espasol', 100)], [order(1, one, { orderNumber: 'AAAAAAAA' }), order(2, one, { orderNumber: 'CCCCCCCC', previousReference: 'DDDDDDDD' })]);
  await force(page, 'AAAAAAAA', 'CCCCCCCC', 'DDDDDDDD', 'BBBBBBBB'); expect((await sell(page, 'Ana')).orderNumber).toBe('BBBBBBBB'); expect(await page.evaluate(() => window.forcedUsed)).toBe(4);
});
test('the code of a deleted order is never given out again', async ({ page }) => {
  await seed(page, [product('p1', 'Espasol', 100)], [order(1, one, { orderNumber: 'AAAAAAAA' })]); await nav(page, '/orders'); await page.getByRole('button', { name: 'Delete AAAAAAAA' }).click(); await page.getByRole('button', { name: 'Delete order' }).click(); await expect.poll(async () => (await readDb(page, 'orders')).length).toBe(0);
  await force(page, 'AAAAAAAA', 'BBBBBBBB'); expect((await sell(page, 'Ana')).orderNumber).toBe('BBBBBBBB');
  expect(await restore(page, backup([order(1, one, { orderNumber: 'AAAAAAAA' })]))).toContain('1 order restored.'); expect((await readDb(page, 'orders')).map(o => o.orderNumber).sort()).toEqual(['AAAAAAAA', 'BBBBBBBB']); // the deleted order itself comes back with its own code
});
test('status changes, reloads and reprints keep the code; old receipts keep their old one', async ({ page }, info) => {
  await seed(page, [product('p1', 'Espasol', 100)], [order(41, one, { customerName: 'Old Customer' })]); const o = await sell(page, 'Ana');
  for (const [who, code] of [['Ana', o.orderNumber], ['Old Customer', 'TE-00041']]) {
    await open(page, '/orders'); await page.getByLabel('Customer name or order reference').fill(who); await expect(page.getByTestId('order-row')).toHaveCount(1); const first = await slip(page, info, 'a.pdf'); expect(first).toContain(code);
    await page.getByRole('button', { name: /Preview/ }).click(); await page.locator('dialog').getByText('Pending', { exact: true }).click(); await expect.poll(async () => (await readDb(page, 'orders')).find(x => x.customerName === who).status).toBe('pending');
    await page.reload(); await page.getByLabel('Customer name or order reference').fill(who); expect(await slip(page, info, 'b.pdf')).toBe(first); expect((await readDb(page, 'orders')).find(x => x.customerName === who).orderNumber).toBe(code);
  }
});
test('orders are found by code, in any letter case or by part of it', async ({ page }) => {
  await seed(page, [], [order(1, one, { orderNumber: 'KQMWRTPA', customerName: 'Ana' }), order(2, one, { orderNumber: 'LZBNHYTC', customerName: 'Ben' }), order(3, one, { customerName: 'Cora' })]); await nav(page, '/orders'); const box = page.getByLabel('Customer name or order reference'), rows = page.getByTestId('order-row');
  for (const [q, who] of [['KQMWRTPA', 'Ana'], ['lzbnhytc', 'Ben'], ['MWRT', 'Ana'], ['TE-00003', 'Cora']]) { await box.fill(q); await expect(rows).toHaveCount(1); await expect(rows).toContainText(who); } await box.fill('FPXWAKRD'); await expect(rows).toHaveCount(0);
});
test('backup, restore and a second device: codes are kept, and never doubled', async ({ page, browser }) => {
  await seed(page, [product('p1', 'Espasol', 100)], [order(1, one, { customerName: 'Old' })]); await sell(page, 'Ana'); const file = await exported(page), before = await readDb(page, 'orders'); expect(file.orders.map(o => o.orderNumber).sort()).toEqual(before.map(o => o.orderNumber).sort());
  expect(await restore(page, file)).toContain('already here'); expect(await readDb(page, 'orders')).toEqual(before);
  // The other device has its own order TE-00001, and one with Ana's code.
  const ana = before.find(o => o.customerName === 'Ana').orderNumber, c = await browser.newContext(); await c.addInitScript(() => localStorage.setItem('tikoyEspasol_introSeen_v1', 'test')); const p = await c.newPage(); await p.goto(new URL('/', page.url()).href); await seed({ goto: u => p.goto(new URL(u, page.url()).href), locator: (...a) => p.locator(...a), evaluate: (...a) => p.evaluate(...a), reload: () => p.reload() }, [], [order(1, one, { id: 'x1', customerName: 'Other' }), order(2, one, { id: 'x2', orderNumber: ana, customerName: 'Clash' })]);
  await p.goto(new URL('/settings', page.url()).href); await p.getByLabel('Backup file').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) }); await p.getByRole('button', { name: 'Restore backup' }).click(); await expect(p.getByText('2 orders got a new reference because the old one was already in use here.')).toBeVisible();
  const all = await readDb(p, 'orders'); expect(all).toHaveLength(4); expect(new Set(all.map(o => o.orderNumber)).size).toBe(4); const get = n => all.find(o => o.customerName === n); expect([get('Other').orderNumber, get('Clash').orderNumber]).toEqual(['TE-00001', ana]);
  for (const [n, was] of [['Old', 'TE-00001'], ['Ana', ana]]) { expect(get(n).orderNumber).toMatch(CODE); expect(get(n).previousReference).toBe(was); const { orderNumber, previousReference, ...rest } = get(n), { orderNumber: x, ...same } = before.find(o => o.customerName === n); expect(rest).toEqual(same); }
  await p.goto(new URL('/orders', page.url()).href); await p.getByLabel('Customer name or order reference').fill('TE-00001'); await expect(p.getByTestId('order-row')).toHaveCount(2); await expect(p.getByText('was TE-00001')).toBeVisible(); await c.close();
});
test('two windows saving at the same moment get different codes', async ({ page, context }) => {
  await seed(page, [product('p1', 'Espasol', 100)]); const b = await context.newPage(); await open(b); for (const [p, n] of [[page, 'Ana'], [b, 'Ben']]) { await open(p, '/new-order'); await p.getByLabel(/Customer name/).fill(n); await pick(p, 'Espasol'); await force(p, 'AAAAAAAA'); await p.locator('button:visible', { hasText: 'Review order' }).click(); }
  await Promise.all([page, b].map(p => p.getByRole('button', { name: 'Save order' }).click())); await expect.poll(async () => (await readDb(page, 'orders')).length).toBe(2); const codes = (await readDb(page, 'orders')).map(o => o.orderNumber); expect(codes).toContain('AAAAAAAA'); expect(new Set(codes).size).toBe(2);
});
test('settings explain the codes, and the old counter is gone', async ({ page }) => { await seed(page); await open(page, '/settings'); await expect(page.locator('main')).toContainText('its own random 8-letter code'); await expect(page.locator('main')).not.toContainText(/next order|Letters before/i); });
test('saving stays quick with 5,000 orders to check against', async ({ page }) => {
  await seed(page, [product('p1', 'Espasol', 100)], Array.from({ length: 5000 }, (_, i) => order(i + 1, Array.from({ length: 5 }, (_, j) => ['Item ' + j, 10, 1])))); await nav(page, '/new-order'); await page.getByLabel(/Customer name/).fill('Ana'); await pick(page, 'Espasol'); await page.locator('button:visible', { hasText: 'Review order' }).click();
  const ms = await page.getByRole('button', { name: 'Save order' }).evaluate(b => new Promise(ok => { const t = performance.now(); new MutationObserver(() => /^Order [A-Z]{8} saved$/.test(document.querySelector('dialog h2')?.textContent) && ok(performance.now() - t)).observe(document.body, { childList: true, subtree: true, characterData: true }); b.click(); }));
  test.info().annotations.push({ type: 'ms to save', description: String(Math.round(ms)) }); expect(ms).toBeLessThan(1500);
});
