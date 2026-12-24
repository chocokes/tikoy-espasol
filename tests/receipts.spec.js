// Prints real PDFs through the browser's print engine and reads them back.
const { execFileSync } = require('child_process'); const fs = require('fs');
const { test, expect, order, seed } = require('./helpers');
const lines = n => Array.from({ length: n }, (_, i) => ['Tikoy ' + (i + 1), 10.25 + i, i + 1]);
const cases = {
  'large total and centavos': [order(9, [['Tikoy Original', 99999.99, 9999], ['Espasol', 10.05, 7], ['Tikoy Special', 0.25, 3]], { customerAddress: '12 Rizal St, Lucena City' }), 1],
  'ten products, long name and address': [order(10, lines(10), { customerName: 'Maria Concepcion Teresita Magdalena Dela Cruz-Villanueva', customerAddress: ('Unit 1204 Tower B, 88 Maharlika Highway corner Quezon Avenue, Barangay Ibabang Dupay, '.repeat(3)).slice(0, 200).trim() }), 1],
  'one product': [order(1, lines(1)), 1], 'three products': [order(2, [['Tikoy Original', 150, 2], ['Espasol', 100, 3], ['Tikoy Special', 200, 1]]), 1], 'ten products': [order(3, lines(10)), 1],
  'long product names': [order(4, [['Tikoy Special with Ube Halaya, Langka and Toasted Coconut XL', 1234.5, 12], ['W'.repeat(60), 99999.99, 9999]]), 1],
  'long customer name': [order(5, lines(3), { customerName: 'Maria Concepcion Teresita Magdalena Dela Cruz-Villanueva y Evangelista-Santos III' .slice(0, 80) }), 1],
  'long address': [order(6, lines(3), { customerAddress: ('Unit 1204 Tower B, 88 Maharlika Highway corner Quezon Avenue, Barangay Ibabang Dupay, '.repeat(3)).slice(0, 200).trim() }), 1],
  'empty address': [order(7, lines(3)), 1], 'forty products (several sheets)': [order(8, lines(40)), null],
};
for (const theme of ['light', 'dark']) for (const [name, [o, pages]] of Object.entries(cases))
  test(`receipt, ${theme}: ${name}`, async ({ page }, info) => {
    await page.addInitScript(t => localStorage.setItem('tikoy-espasol-theme', t), theme); await seed(page, [], [o]); await page.goto('/orders');
    await page.getByRole('button', { name: /^Print/ }).last().click(); await expect.poll(() => page.evaluate(() => window.prints.length)).toBe(1);
    const cut = await page.evaluate(() => { document.fonts.ready; return [...document.querySelectorAll('#print-root *')].filter(e => e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 && getComputedStyle(e).overflow !== 'visible').length; }); expect(cut).toBe(0);
    const f = info.outputPath('r.pdf'); fs.writeFileSync(f, await page.pdf({ preferCSSPageSize: true, printBackground: false }));
    const meta = execFileSync('pdfinfo', [f]).toString(); const size = /Page size:\s+([\d.]+) x ([\d.]+) pts/.exec(meta).slice(1).map(v => v * 25.4 / 72); expect(Math.abs(size[0] - 105)).toBeLessThan(0.2); expect(Math.abs(size[1] - 148.5)).toBeLessThan(0.2); const n = +/Pages:\s+(\d+)/.exec(meta)[1]; if (pages) expect(n).toBe(pages); else expect(n).toBeGreaterThan(1);
    const text = execFileSync('pdftotext', ['-layout', f, '-']).toString(), flat = text.replace(/\s+/g, '').toUpperCase(); const has = s => expect(flat).toContain(String(s).replace(/\s+/g, '').toUpperCase());
    const peso = c => (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2 });
    for (const s of ['Tikoy Espasol', 'Order Receipt', o.orderNumber, 'December 20, 2026', '2:05 PM', 'TOTAL:', peso(o.totalCentavos)]) has(s);
    for (const l of o.lines) { has(peso(l.priceCentavos)); has(peso(l.costCentavos)); has(l.quantity.toLocaleString('en-US')); } if (o.lines.length < 11 && !name.includes('long product')) for (const l of o.lines) for (const w of l.name.split(' ')) has(w);
    if (!name.includes('long customer')) has(o.customerName); expect(flat.includes('CUSTOMERADDRESS:')).toBe(o.customerAddress !== ''); if (o.customerAddress && o.customerAddress.length < 60) has(o.customerAddress);
    for (const s of ['Sweet Traditions. Made with Love.', 'FB: Tikoy Espasol', 'Contact: 0916 676 0375', 'Address: Silangan Lazaan, Nagcarlan, Laguna', 'Thank you for your order!']) has(s);
    const logos = execFileSync('pdfimages', ['-list', f]).toString().split('\n').map(l => l.trim().split(/\s+/)).filter(l => l[2] === 'image'); expect(logos).toHaveLength(1); expect(logos[0][0]).toBe('1'); expect(logos[0][3]).toBe(logos[0][4]); expect(Math.abs(logos[0][12] / logos[0][13] - 1)).toBeLessThan(0.02); expect(+logos[0][12]).toBeGreaterThan(300); // one logo, not stretched, sharp expect(flat).not.toMatch(/DASHBOARD|ORDERHISTORY|SETTINGS|PREVIEW/);
    for (const p of text.split('\f').slice(0, n)) expect(p.trim()).not.toBe('');
    // The black frame: unbroken on all four sides of every sheet, with even margins.
    for (let i = 1; i <= n; i++) { const img = execFileSync('pdftoppm', ['-r', '254', '-gray', '-f', i, '-l', i, f], { maxBuffer: 1e8 }); const head = /^P5\s(\d+)\s(\d+)\s255\s/.exec(img.subarray(0, 40).toString('latin1')), W = +head[1], H = +head[2], px = img.subarray(head[0].length); const dark = (x, y) => px[y * W + x] < 110;
      const col = x => { let k = 0; for (let y = 0; y < H; y++) k += dark(x, y); return k / H; }, row = y => { let k = 0; for (let x = 0; x < W; x++) k += dark(x, y); return k / W; };
      let l = 0, r = W - 1, t = 0, b = H - 1; while (l < W && !col(l)) l++; while (r > 0 && !col(r)) r--; while (t < H && !row(t)) t++; while (b > 0 && !row(b)) b--; const mm = [l, W - 1 - r, t, H - 1 - b].map(v => v / 10); for (const m of mm) { expect(m).toBeGreaterThan(3.7); expect(m).toBeLessThan(5); }
      expect(col(l + 1)).toBeGreaterThan(0.92); expect(col(r - 1)).toBeGreaterThan(0.92); expect(row(t + 1)).toBeGreaterThan(0.89); expect(row(b - 1)).toBeGreaterThan(0.89); }
    // Every word must sit inside the frame (sheet 297.6 x 420.9 pt).
    const box = execFileSync('pdftotext', ['-bbox', f, '-']).toString(); for (const m of box.matchAll(/<word xMin="([\d.-]+)" yMin="([\d.-]+)" xMax="([\d.-]+)" yMax="([\d.-]+)"/g)) { expect(+m[1]).toBeGreaterThanOrEqual(21); expect(+m[3]).toBeLessThanOrEqual(276.6); expect(+m[2]).toBeGreaterThanOrEqual(12.5); expect(+m[4]).toBeLessThanOrEqual(403); }
  });
test('printing a page with no receipt open prints a notice, not the dashboard', async ({ page }, info) => { await seed(page); const f = info.outputPath('n.pdf'); fs.writeFileSync(f, await page.pdf({ preferCSSPageSize: true })); const t = execFileSync('pdftotext', [f, '-']).toString(); expect(t).toContain('No receipt is open'); expect(t).not.toContain('Overall sales'); });
test('sheet size: exact in print and preview, and nothing left of the old one', async ({ page }) => {
  await seed(page, [], [order(1, lines(3))]); await page.goto('/orders'); await page.getByRole('button', { name: /Preview/ }).first().click(); await expect(page.locator('dialog')).toContainText('1/4 A4 paper (105 × 148.5 mm)');
  const r = await page.evaluate(() => { const mm = v => v / 96 * 25.4, rules = [...document.styleSheets].flatMap(s => [...s.cssRules]).filter(r => r instanceof CSSPageRule).map(r => r.cssText), e = document.querySelector('.receipt-paper'), f = e.querySelector('.receipt'); return { rules, paper: [mm(e.offsetWidth), mm(e.offsetHeight)], css: [getComputedStyle(e).width, getComputedStyle(e).height].map(v => mm(parseFloat(v))), frame: [mm(f.offsetLeft), mm(f.offsetTop), mm(f.offsetWidth), mm(f.offsetHeight)] }; });
  expect(r.rules).toHaveLength(1); expect(r.rules[0].replace(/\s+/g, ' ')).toMatch(/size: 105mm 148\.5mm; margin: 4mm;|margin: 4mm; size: 105mm 148\.5mm;/); expect(Math.abs(r.css[0] - 105)).toBeLessThan(0.05); expect(Math.abs(r.css[1] - 148.5)).toBeLessThan(0.05); expect(Math.abs(r.frame[2] - 96.6)).toBeLessThan(0.4); expect(Math.abs(r.frame[3] - 139.4)).toBeLessThan(0.4);
  await page.goto('/settings'); await expect(page.locator('main')).toContainText('1/4 A4, 105 × 148.5 mm'); await expect(page.locator('main')).not.toContainText(/4R|4 × 6/);
});
for (const n of [1, 12, 18, 40]) test(`A6 paper (105 x 148 mm) also works: ${n} products`, async ({ page }, info) => {
  await seed(page, [], [order(1, lines(n))]); await page.goto('/orders'); await page.getByRole('button', { name: /^Print/ }).last().click(); const f = info.outputPath('a6.pdf'), pages = async o => { fs.writeFileSync(f, await page.pdf(o)); return +/Pages:\s+(\d+)/.exec(execFileSync('pdfinfo', [f]).toString())[1]; };
  const sheets = await page.locator('#print-root .receipt').count(); expect(await pages({ preferCSSPageSize: true })).toBe(sheets); expect(await pages({ width: '105mm', height: '148mm', margin: { top: '4mm', bottom: '4mm', left: '4mm', right: '4mm' } })).toBe(sheets);
});
test('the frame prints equally thick on all four sides of every sheet', async ({ page }, info) => {
  await seed(page, [], [order(1, lines(40))]); await page.goto('/orders'); await page.getByRole('button', { name: /^Print/ }).last().click(); const f = info.outputPath('b.pdf'); fs.writeFileSync(f, await page.pdf({ preferCSSPageSize: true })); const n = await page.locator('#print-root .receipt').count(); expect(n).toBeGreaterThan(1);
  for (let i = 1; i <= n; i++) { const img = execFileSync('pdftoppm', ['-r', '1200', '-gray', '-f', i, '-l', i, f], { maxBuffer: 1e9, stdio: ['ignore', 'pipe', 'ignore'] }), head = /^P5\s(\d+)\s(\d+)\s255\s/.exec(img.subarray(0, 40).toString('latin1')), W = +head[1], H = +head[2], px = img.subarray(head[0].length);
    const line = (get, from, step) => { let k = from; while (get(k) >= 128) k += step; let t = 0; while (get(k) < 128) { k += step; t++; } return t / 1200 * 25.4; }, y = Math.round(H * 0.9), x = Math.round(W * 0.06), across = k => px[y * W + k], down = k => px[k * W + x];
    const t = [line(across, 0, 1), line(across, W - 1, -1), line(down, 0, 1), line(down, H - 1, -1)]; expect(Math.min(...t)).toBeGreaterThan(0.22); expect(Math.max(...t) - Math.min(...t)).toBeLessThan(0.06); }
});
test('Print Receipt opens the print window at once, with only the receipt in it', async ({ page }) => {
  await seed(page, [], [order(1, lines(12))]); await page.goto('/orders'); await page.getByRole('button', { name: /^Print/ }).last().waitFor();
  const r = await page.getByRole('button', { name: /^Print/ }).last().evaluate(e => new Promise(done => { const from = performance.now(); window.print = () => done({ ms: performance.now() - from, sheets: document.querySelectorAll('#print-root .receipt').length, text: document.querySelector('#print-root').textContent }); e.click(); }));
  test.info().annotations.push({ type: 'ms to print window', description: String(Math.round(r.ms)) }); expect(r.ms).toBeLessThan(1000); expect(r.sheets).toBe(1); expect(r.text).toContain('TE-00001');
  await page.emulateMedia({ media: 'print' }); const shown = await page.evaluate(() => [...document.body.children].filter(e => getComputedStyle(e).display !== 'none' && !/SCRIPT|STYLE|TEMPLATE/.test(e.tagName)).map(e => e.id)); expect(shown).toEqual(['print-root']);
});
test('a reprint days later matches the first print exactly, date and time included', async ({ page }, info) => {
  const print = async name => { const n = await page.evaluate(() => window.prints.length); await page.getByRole('button', { name: /^Print/ }).last().click(); await expect.poll(() => page.evaluate(() => window.prints.length)).toBe(n + 1); const f = info.outputPath(name); fs.writeFileSync(f, await page.pdf({ preferCSSPageSize: true })); return execFileSync('pdftotext', ['-layout', f, '-']).toString(); };
  for (const [i, extra] of [{ customerName: 'Al' }, { customerName: 'Maria Concepcion Teresita Dela Cruz-Villanueva', customerAddress: '12 Rizal St, Lucena City' }].entries()) {
    await page.clock.setFixedTime('2026-12-20T06:06:00Z'); await seed(page, [], [order(i + 1, lines(i ? 14 : 1), extra)]); await page.goto('/orders'); const first = await print(`first${i}.pdf`); expect(first).toContain('December 20, 2026'); expect(first).toContain('2:05 PM');
    await page.clock.setFixedTime('2027-02-03T11:30:00Z'); await page.goto('/orders'); expect(await print(`again${i}.pdf`)).toBe(first);
  }
});
for (const [name, paper] of [['A4', { format: 'A4' }], ['Letter', { format: 'Letter' }]]) test(`printer stuck on ${name}: full size, complete, no extra pages`, async ({ page }, info) => {
  await seed(page, [], [order(1, lines(12))]); await page.goto('/orders'); await page.getByRole('button', { name: /^Print/ }).last().click(); const f = info.outputPath('big.pdf'); await page.addStyleTag({ content: `@page { size: ${name}; margin: 10mm }` }); fs.writeFileSync(f, await page.pdf({ preferCSSPageSize: true }));
  expect(execFileSync('pdfinfo', [f]).toString()).toMatch(/Pages:\s+1\b/); const img = execFileSync('pdftoppm', ['-r', '254', '-gray', f], { maxBuffer: 1e9, stdio: ['ignore', 'pipe', 'ignore'] }), head = /^P5\s(\d+)\s(\d+)\s255\s/.exec(img.subarray(0, 40).toString('latin1')), W = +head[1], H = +head[2], px = img.subarray(head[0].length); let l = W, r = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (px[y * W + x] < 110) { if (x < l) l = x; if (x > r) r = x; } expect(Math.abs((r - l + 1) / 10 - 96.6)).toBeLessThan(0.5);
});
test('settings explain what to do when the printer lacks the size', async ({ page }) => { await seed(page); await page.goto('/settings'); const d = page.locator('.paper-help'); await expect(d.locator('dl')).toBeHidden(); await d.locator('summary').click(); for (const t of ['A6', '10.5 cm', '14.85 cm', 'Manage Custom Sizes']) await expect(d).toContainText(t); });
test('logo: in place at the moment of printing, whole, centred and never stretched', async ({ page }) => {
  for (const n of [1, 10, 17]) {
    await seed(page, [], [order(1, lines(n).map(([a, b]) => [a, b, 1]))]); await page.goto('/orders');
    const r = await page.getByRole('button', { name: /^Print/ }).last().evaluate(e => new Promise(done => { window.print = () => { const i = document.querySelector('#print-root .receipt-logo'); done({ ready: i.complete && i.naturalWidth, src: i.getAttribute('src'), sheets: document.querySelectorAll('#print-root .receipt').length }); }; e.click(); }));
    expect(r.ready).toBe(720); expect(r.src).toMatch(/^\/assets\/receipt-logo-/); expect(r.sheets).toBe(1);
    await page.emulateMedia({ media: 'print' }); const g = await page.evaluate(() => { const i = document.querySelector('#print-root .receipt-logo').getBoundingClientRect(), f = document.querySelector('#print-root .receipt').getBoundingClientRect(), b = document.querySelector('#print-root .receipt-brand').getBoundingClientRect(); return { w: i.width / 96 * 25.4, ratio: i.width / i.height, off: i.left + i.width / 2 - f.left - f.width / 2, over: i.bottom - b.top }; }); await page.emulateMedia({ media: null });
    expect(g.w).toBeGreaterThan(17.5); expect(Math.abs(g.ratio - 1)).toBeLessThan(0.005); expect(Math.abs(g.off)).toBeLessThan(0.6); expect(g.over).toBeLessThanOrEqual(0);
  }
});
test('no text on any receipt is smaller than 7 pt', async ({ page }) => {
  for (const n of [1, 10, 17, 40]) { await seed(page, [], [order(1, lines(n))]); await page.goto('/orders'); await page.getByRole('button', { name: /^Print/ }).last().click(); await expect.poll(() => page.evaluate(() => window.prints.length)).toBe(1);
    expect(await page.evaluate(() => Math.min(...[...document.querySelectorAll('#print-root .receipt *')].filter(e => [...e.childNodes].some(c => c.nodeType === 3 && c.textContent.trim())).map(e => parseFloat(getComputedStyle(e).fontSize) * 0.75)))).toBeGreaterThan(6.99); }
});
test('the logo file is saved in the project with a clear background', async ({ request }) => { const r = await request.get('/public/images/tikoy-espasol-logo.png'); expect(r.headers()['content-type']).toContain('image/png'); const b = await r.body(); expect([b.readUInt32BE(16), b.readUInt32BE(20), b[25]]).toEqual([1254, 1254, 6]); });
test('receipts print with the logo while offline', async ({ page, context }) => {
  await seed(page, [], [order(1, lines(3))]); await page.goto('/orders'); await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForFunction(async () => { for (const k of await caches.keys()) if ((await (await caches.open(k)).keys()).some(r => /receipt-logo/.test(r.url))) return true; return false; }); await page.reload(); await context.setOffline(true); await page.reload();
  const r = await page.getByRole('button', { name: /^Print/ }).last().evaluate(e => new Promise(done => { window.print = () => done(document.querySelector('#print-root .receipt-logo').naturalWidth); e.click(); })); expect(r).toBe(720); await context.setOffline(false);
});
test.describe(() => {
  test.use({ allowErrors: true, serviceWorkers: 'block' });
  test('logo missing: the receipt still prints, with no broken picture', async ({ page }) => { await page.route('**/receipt-logo-*', r => r.abort()); await seed(page, [], [order(1, lines(3))]); await page.goto('/orders'); await page.getByRole('button', { name: /^Print/ }).last().click(); await expect.poll(() => page.evaluate(() => window.prints.length)).toBe(1); await expect(page.locator('#print-root .receipt-logo')).toHaveCSS('visibility', 'hidden'); await expect(page.locator('#print-root .receipt-total')).toContainText('TOTAL:'); });
});
