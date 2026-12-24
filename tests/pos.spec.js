const { test, expect, open, readDb, product, order, seed, nav, addProduct, pick, qty, total, review, save } = require('./helpers');
const three = [product('p1', 'Tikoy Original', 150), product('p2', 'Espasol', 100), product('p3', 'Tikoy Special', 200)];
const cost = (page, name) => page.getByTestId('order-line').filter({ hasText: name }).getByTestId('line-cost');

test.describe('navigation', () => {
  test('every page opens from the menu, back and forward', async ({ page }) => {
    await open(page);
    for (const h of ['/products', '/new-order', '/orders', '/sales', '/settings', '/']) await nav(page, h);
    await page.goBack(); await expect(page.locator('h1')).toHaveText('Settings');
    await page.goForward(); await expect(page.locator('h1')).toHaveText('Dashboard');
  });
  test('works where scrollTo returns nothing (older browsers)', async ({ page }) => {
    await page.addInitScript(() => { window.scrollTo = () => undefined; });
    await open(page); await nav(page, '/products'); await nav(page, '/orders');
  });
  test('direct links and unknown addresses', async ({ page }) => {
    for (const [u, h] of [['/new-order', 'New Order'], ['/products', 'Product Management'], ['/orders', 'Order History'], ['/sales', 'Daily Sales Summary'], ['/settings', 'Settings'], ['/nope/x', 'Page not found']]) { await open(page, u); await expect(page.locator('h1')).toHaveText(h); }
  });
});

test.describe('calculations', () => {
  test('case A: 150x2 + 100x3 + 200x1 = 800', async ({ page }) => {
    await seed(page, three); await nav(page, '/new-order');
    for (const [n, q] of [['Tikoy Original', 2], ['Espasol', 3], ['Tikoy Special', 1]]) { await pick(page, n); await qty(page, n, q); }
    await expect(cost(page, 'Tikoy Original')).toHaveText('₱300.00'); await expect(cost(page, 'Espasol')).toHaveText('₱300.00'); await expect(cost(page, 'Tikoy Special')).toHaveText('₱200.00');
    await expect(total(page)).toHaveText('₱800.00');
  });
  test('case B: 99.50x3 + 125.75x2 = 550', async ({ page }) => {
    await seed(page, [product('a', 'Ube', 99.5), product('b', 'Pandan', 125.75)]); await nav(page, '/new-order');
    await pick(page, 'Ube'); await qty(page, 'Ube', 3); await pick(page, 'Pandan'); await qty(page, 'Pandan', 2);
    await expect(cost(page, 'Ube')).toHaveText('₱298.50'); await expect(cost(page, 'Pandan')).toHaveText('₱251.50'); await expect(total(page)).toHaveText('₱550.00');
  });
  test('case C: one product, float traps, large quantity, zero and junk quantity', async ({ page }) => {
    await seed(page, [product('a', 'Dime', 0.1), product('b', 'Max', 99999.99), product('c', 'Odd', 1.15)]); await nav(page, '/new-order');
    await pick(page, 'Dime'); await expect(total(page)).toHaveText('₱0.10'); await qty(page, 'Dime', 3); await expect(total(page)).toHaveText('₱0.30');
    await pick(page, 'Odd'); await qty(page, 'Odd', 3); await expect(total(page)).toHaveText('₱3.75');
    await qty(page, 'Dime', 0); await expect(page.getByLabel('Quantity of Dime')).toHaveValue('3');
    await qty(page, 'Dime', '-5'); await expect(page.getByLabel('Quantity of Dime')).toHaveValue('5');
    await qty(page, 'Dime', 'abc'); await expect(page.getByLabel('Quantity of Dime')).toHaveValue('5');
    await pick(page, 'Max'); await qty(page, 'Max', 123456); await expect(page.getByLabel('Quantity of Max')).toHaveValue('9999');
    await expect(cost(page, 'Max')).toHaveText('₱999,899,900.01'); await expect(total(page)).toHaveText('₱999,899,903.96');
  });
});

test.describe('products', () => {
  test('add, edit, delete, and stay after refresh', async ({ page }) => {
    await open(page, '/products'); await addProduct(page, 'Buko Pandan', '75.25');
    await expect(page.getByRole('heading', { name: 'Buko Pandan' })).toBeVisible(); await expect(page.locator('main')).toContainText('₱75.25');
    await page.getByRole('button', { name: 'Edit Buko Pandan' }).click(); await page.getByLabel('Item name').fill('Buko'); await page.getByLabel('Price per item').fill('1,080'); await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.locator('main')).toContainText('₱1,080.00'); await page.reload(); await expect(page.getByRole('heading', { name: 'Buko' })).toBeVisible();
    await page.getByRole('button', { name: 'Delete Buko' }).click(); await page.getByRole('button', { name: 'Keep product' }).click(); await expect(page.getByRole('heading', { name: 'Buko' })).toBeVisible();
    await page.getByRole('button', { name: 'Delete Buko' }).click(); await page.getByRole('button', { name: 'Delete product' }).click(); await expect(page.getByText('No products yet')).toBeVisible();
    await page.reload(); await expect(page.getByText('No products yet')).toBeVisible();
  });
  for (const [price, msg] of [['-5', 'can’t be negative'], ['', 'Enter a price'], ['abc', 'numbers only'], ['0', 'more than ₱0'], ['1.999', 'two decimals'], ['1e5', 'numbers only'], ['1000000', 'highest price']])
    test(`rejects price "${price}"`, async ({ page }) => { await open(page, '/products'); await addProduct(page, 'X', price); await expect(page.locator('dialog')).toContainText(msg); expect(await readDb(page, 'products')).toEqual([]); });
  test('rejects blank and duplicate names; markup is shown as text', async ({ page }) => {
    await open(page, '/products'); await addProduct(page, '   ', '5'); await expect(page.locator('dialog')).toContainText('Enter the item name'); await page.getByRole('button', { name: 'Cancel' }).click();
    await addProduct(page, '<img src=x onerror=alert(1)>', '5'); await expect(page.getByRole('heading', { name: '<img src=x' })).toBeVisible();
    await addProduct(page, '<IMG src=x onerror=alert(1)>', '6'); await expect(page.locator('dialog')).toContainText('already in your products');
  });
});

test.describe('orders', () => {
  test('address optional; address saved; remove, clear, validation', async ({ page }) => {
    await seed(page, three); await nav(page, '/new-order');
    await review(page); await expect(page.getByText('Enter the customer’s name.').first()).toBeVisible();
    await page.getByLabel(/Customer name/).fill('Ana'); await review(page); await expect(page.getByText('Add at least one item to the order.').first()).toBeVisible();
    await pick(page, 'Espasol'); await pick(page, 'Tikoy Special'); await page.getByRole('button', { name: 'Remove Espasol' }).click(); await expect(total(page)).toHaveText('₱200.00');
    await save(page); await expect(page.getByTestId('receipt-preview')).not.toContainText('Customer Address'); await page.getByRole('button', { name: 'New order' }).click();
    await page.getByLabel(/Customer name/).fill('Ben'); await page.getByLabel(/Customer address/).fill('12 Rizal St, Lucena'); await pick(page, 'Espasol'); await save(page);
    await expect(page.getByTestId('receipt-preview')).toContainText('12 Rizal St, Lucena'); await page.getByRole('button', { name: 'New order' }).click();
    const o = await readDb(page, 'orders'); expect(o.map(x => [x.customerName, x.customerAddress]).sort()).toEqual([['Ana', ''], ['Ben', '12 Rizal St, Lucena']]);
    await pick(page, 'Espasol'); await page.getByRole('button', { name: 'Clear order' }).click(); await page.getByRole('button', { name: 'Clear order' }).last().click(); await expect(page.getByText('Tap a product to add it here.')).toBeVisible();
  });
  test('draft survives refresh; double tap saves once; repeat order asks first', async ({ page }) => {
    await seed(page, three); await nav(page, '/new-order'); await page.getByLabel(/Customer name/).fill('Ana'); await pick(page, 'Espasol'); await page.waitForTimeout(200);
    await page.reload(); await expect(page.getByLabel(/Customer name/)).toHaveValue('Ana'); await expect(total(page)).toHaveText('₱100.00');
    await review(page); await page.getByRole('button', { name: 'Save order' }).evaluate(b => { b.click(); b.click(); b.click(); });
    await expect(page.locator('dialog h2')).toHaveText(/saved/); expect((await readDb(page, 'orders')).length).toBe(1);
    await page.getByRole('button', { name: 'New order' }).click(); await page.getByLabel(/Customer name/).fill('Ana'); await pick(page, 'Espasol'); await review(page); await page.getByRole('button', { name: 'Save order' }).click();
    await expect(page.getByText('Save the same order again?')).toBeVisible(); await page.getByRole('button', { name: 'Don’t save' }).click(); expect((await readDb(page, 'orders')).length).toBe(1);
  });
  test('history: search, dates, open, status, delete', async ({ page }) => {
    await seed(page, [], [order(1, [['A', 10, 1]], { customerName: 'José Cruz', createdAt: '2026-12-01T02:00:00Z' }), order(2, [['B', 20, 1]], { createdAt: '2026-12-10T02:00:00Z' }), order(3, [['C', 30, 1]], { createdAt: '2026-12-20T02:00:00Z' })]);
    await nav(page, '/orders'); const rows = page.getByTestId('order-row'); await expect(rows).toHaveCount(3);
    const s = page.getByLabel('Customer name or order number'); await s.fill('jose'); await expect(rows).toHaveCount(1); await s.fill('te-00003'); await expect(rows).toHaveCount(1); await s.fill('zzz'); await expect(page.getByText('No orders match')).toBeVisible(); await s.fill('');
    await page.getByLabel('From').fill('2026-12-05'); await page.getByLabel('To', { exact: true }).fill('2026-12-10'); await expect(rows).toHaveCount(1); await expect(rows).toContainText('TE-00002');
    await rows.getByRole('button', { name: /Preview/ }).click(); await page.getByLabel('Cancelled').click(); await expect(page.getByLabel('Cancelled')).toBeChecked(); await expect(page.getByTestId('receipt-preview')).toContainText('Order cancelled'); await page.getByRole('button', { name: 'Close' }).click();
    await rows.getByRole('button', { name: /^Delete/ }).click(); await page.getByRole('button', { name: 'Keep order' }).click(); await expect(rows).toHaveCount(1);
    await rows.getByRole('button', { name: /^Delete/ }).click(); await page.getByRole('button', { name: 'Delete order' }).click(); await expect(page.getByText('No orders match')).toBeVisible(); expect((await readDb(page, 'orders')).length).toBe(2);
  });
  test('old orders keep their price; the open draft takes the new one', async ({ page }) => {
    await seed(page, three, [order(1, [['Espasol', 100, 2]])]); await nav(page, '/new-order'); await pick(page, 'Espasol');
    await nav(page, '/products'); await page.getByRole('button', { name: 'Edit Espasol' }).click(); await page.getByLabel('Price per item').fill('130'); await page.getByRole('button', { name: 'Save changes' }).click(); await expect(page.locator('main')).toContainText('₱130.00');
    await nav(page, '/orders'); await expect(page.getByTestId('order-row')).toContainText('₱200.00'); await nav(page, '/new-order'); await expect(total(page)).toHaveText('₱130.00');
  });
});

for (const [who, address] of [['without an address', ''], ['with an address', 'Brgy. 5, Tayabas, Quezon']])
  test(`full cashier shift ${who}`, async ({ page }) => {
    await seed(page, three); await nav(page, '/new-order'); await page.getByLabel(/Customer name/).fill('Juan Dela Cruz'); if (address) await page.getByLabel(/Customer address/).fill(address);
    for (const [n, q] of [['Tikoy Original', 2], ['Espasol', 3], ['Tikoy Special', 1]]) { await pick(page, n); await qty(page, n, q); }
    await expect(total(page)).toHaveText('₱800.00'); await save(page); await page.locator('dialog').getByRole('button', { name: 'Print Receipt' }).click(); await expect.poll(() => page.evaluate(() => window.prints)).toEqual(['Receipt TE-00001']);
    await page.getByRole('button', { name: 'New order' }).click(); await nav(page, '/'); await expect(page.locator('dl').first()).toContainText('₱800.00');
    await nav(page, '/orders'); await page.getByLabel('Customer name or order number').fill('juan'); await page.getByRole('button', { name: /Preview/ }).click();
    const r = page.getByTestId('receipt-preview'); await expect(r).toContainText('₱800.00'); address ? await expect(r).toContainText(address) : await expect(r).not.toContainText('Customer Address');
    await page.locator('dialog').getByRole('button', { name: 'Print Receipt' }).click(); await expect.poll(() => page.evaluate(() => window.prints.length)).toBe(2);
    await page.reload(); await expect(page.getByTestId('order-row')).toContainText('₱800.00');
  });

test.describe('Philippine time, on a device set to New York time', () => {
  test.use({ timezoneId: 'America/New_York' });
  test('date, AM/PM and history use Manila and never move', async ({ page }) => {
    await page.clock.setFixedTime('2026-12-24T16:05:00Z'); await seed(page, three); await expect(page.locator('main')).toContainText('Friday, December 25, 2026');
    await nav(page, '/new-order'); await page.getByLabel(/Customer name/).fill('Ana'); await pick(page, 'Espasol'); await save(page);
    const r = page.getByTestId('receipt-preview'); await expect(r).toContainText('December 25, 2026'); await expect(r).toContainText('12:05 AM'); expect((await readDb(page, 'orders'))[0].createdAt).toBe('2026-12-24T16:05:00.000Z');
    await page.clock.setFixedTime('2026-12-30T04:00:00Z'); await open(page, '/orders'); await page.getByRole('button', { name: /Preview/ }).click(); await expect(r).toContainText('December 25, 2026'); await expect(r).toContainText('12:05 AM');
  });
});

test.describe('storage', () => {
  test('closing and reopening keeps data and theme', async ({ page, context }) => {
    await seed(page, three, [order(1, [['A', 10, 1]])]); await page.getByRole('button', { name: 'Switch to dark mode' }).locator('visible=true').click(); await page.close();
    const p = await context.newPage(); await open(p); await expect(p.locator('.intro')).toHaveCount(0); await expect(p.locator('html')).toHaveAttribute('data-theme', 'dark'); await expect(p.locator('main')).toContainText('3 products'); await expect(p.locator('main')).toContainText('1 saved order');
  });
  test('backup and restore round trip; bad files refused', async ({ page, browser }) => {
    await seed(page, three, [order(7, [['A', 10.5, 2]])]); await open(page, '/settings');
    const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download backup' }).click()]); const file = await d.path();
    const c = await browser.newContext(); await c.addInitScript(() => localStorage.setItem('tikoyEspasol_introSeen_v1', 'test')); const p = await c.newPage(); await p.goto(new URL('/settings', page.url()).href);
    const input = p.getByLabel('Backup file'); await input.setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('nope') }); await expect(p.getByText('isn’t a Tikoy Espasol backup')).toBeVisible();
    const bad = JSON.parse(require('fs').readFileSync(file)); bad.orders[0].totalCentavos = 1; await input.setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(bad)) }); await expect(p.getByText(/Nothing was restored/)).toBeVisible(); expect(await readDb(p, 'products')).toEqual([]);
    await input.setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: require('fs').readFileSync(file) }); await p.getByRole('button', { name: 'Restore backup' }).click(); await expect(p.getByText('3 products and 1 order restored.')).toBeVisible();
    expect(await readDb(p, 'orders')).toEqual(await readDb(page, 'orders')); await expect(p.getByText('TE-00008')).toBeVisible(); await c.close();
  });
  test.describe(() => {
    test.use({ allowErrors: true });
    test('damaged records do not lock the app, and are not deleted', async ({ page }) => {
      await seed(page, three, [order(1, [['A', 10, 1]]), { id: 'bad1' }, { ...order(2, [['A', 10, 1]]), lines: null }], [['products', { id: 'bad3' }], ['meta', { foo: 1 }, 'draft']]);
      await expect(page.getByRole('alert')).toContainText('3 saved records can’t be read'); await expect(page.locator('main')).toContainText('1 saved order');
      for (const h of ['/new-order', '/products', '/orders', '/sales', '/settings']) await nav(page, h); expect((await readDb(page, 'orders')).length).toBe(3); expect((await readDb(page, 'products')).length).toBe(4);
    });
    test('blocked storage shows a clear message', async ({ page }) => { await page.addInitScript(() => { IDBFactory.prototype.open = () => { throw new DOMException('denied', 'SecurityError'); }; }); await page.goto('/'); await expect(page.getByText('This browser can’t save orders')).toBeVisible(); });
    test('a failed save says so and keeps the order', async ({ page }) => {
      await seed(page, three); await nav(page, '/new-order'); await page.getByLabel(/Customer name/).fill('Ana'); await pick(page, 'Espasol'); await review(page);
      await page.evaluate(() => { IDBObjectStore.prototype.add = () => { throw new DOMException('full', 'QuotaExceededError'); }; }); await page.getByRole('button', { name: 'Save order' }).click(); await expect(page.getByText('The order was not saved. Nothing was lost.')).toBeVisible();
      await page.reload(); await expect(page.getByLabel(/Customer name/)).toHaveValue('Ana'); expect(await readDb(page, 'orders')).toEqual([]);
    });
  });
});

test('performance: 5,000 orders and 200 products stay usable', async ({ page }) => {
  const many = Array.from({ length: 5000 }, (_, i) => order(i + 1, [['A', 10, 1], ['B', 5.5, 2]], { createdAt: new Date(Date.UTC(2026, 0, 1) + i * 5e6).toISOString() }));
  await seed(page, Array.from({ length: 200 }, (_, i) => product('p' + i, 'Item ' + i, 10 + i)), many);
  const time = async f => { const t = Date.now(); await f(); return Date.now() - t; };
  const ms = { reload: await time(async () => { await page.reload(); await page.locator('h1').waitFor(); }), newOrder: await time(async () => { await nav(page, '/new-order'); await page.getByRole('button', { name: /^Add Item 199,/ }).waitFor(); }), history: await time(async () => { await nav(page, '/orders'); await page.getByTestId('order-row').first().waitFor(); }), search: await time(async () => { await page.getByLabel('Customer name or order number').fill('TE-04999'); await expect(page.getByTestId('order-row')).toHaveCount(1); }), sales: await time(async () => { await nav(page, '/sales'); await page.locator('figure').waitFor(); }) };
  test.info().annotations.push({ type: 'ms', description: JSON.stringify(ms) }); for (const v of Object.values(ms)) expect(v).toBeLessThan(3000);
});

test('PWA: installs a service worker and works offline', async ({ page, context }) => {
  await seed(page, three); await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForFunction(async () => (await Promise.all((await caches.keys()).map(async k => (await (await caches.open(k)).keys()).length))).reduce((a, b) => a + b, 0) >= 15);
  await page.reload(); await page.waitForFunction(() => navigator.serviceWorker.controller); await context.setOffline(true); await page.goto('/new-order'); await pick(page, 'Espasol'); await expect(total(page)).toHaveText('₱100.00');
  await context.setOffline(false); const m = await page.evaluate(async () => (await fetch('/manifest.webmanifest')).json()); expect(m.display).toBe('standalone'); for (const i of m.icons) expect((await page.request.get(i.src)).headers()['content-type']).toBe('image/png');
});
