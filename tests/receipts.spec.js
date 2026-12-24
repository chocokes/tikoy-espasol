// Prints real PDFs through the browser's print engine and reads them back.
const { execFileSync } = require('child_process'); const fs = require('fs');
const { test, expect, order, seed } = require('./helpers');
const lines = n => Array.from({ length: n }, (_, i) => ['Tikoy ' + (i + 1), 10.25 + i, i + 1]);
const cases = {
  'one product': [order(1, lines(1)), 1], 'three products': [order(2, [['Tikoy Original', 150, 2], ['Espasol', 100, 3], ['Tikoy Special', 200, 1]]), 1], 'ten products': [order(3, lines(10)), 1],
  'long product names': [order(4, [['Tikoy Special with Ube Halaya, Langka and Toasted Coconut XL', 1234.5, 12], ['W'.repeat(60), 99999.99, 9999]]), 1],
  'long customer name': [order(5, lines(3), { customerName: 'Maria Concepcion Teresita Magdalena Dela Cruz-Villanueva y Evangelista-Santos III' .slice(0, 80) }), 1],
  'long address': [order(6, lines(3), { customerAddress: ('Unit 1204 Tower B, 88 Maharlika Highway corner Quezon Avenue, Barangay Ibabang Dupay, '.repeat(3)).slice(0, 200).trim() }), 1],
  'empty address': [order(7, lines(3)), 1], 'forty products (several sheets)': [order(8, lines(40)), null],
};
for (const theme of ['light', 'dark']) for (const [name, [o, pages]] of Object.entries(cases))
  test(`4R receipt, ${theme}: ${name}`, async ({ page }, info) => {
    await page.addInitScript(t => localStorage.setItem('tikoy-espasol-theme', t), theme); await seed(page, [], [o]); await page.goto('/orders');
    await page.getByRole('button', { name: /^Print/ }).last().click(); await expect.poll(() => page.evaluate(() => window.prints.length)).toBe(1);
    const cut = await page.evaluate(() => { document.fonts.ready; return [...document.querySelectorAll('#print-root *')].filter(e => e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 && getComputedStyle(e).overflow !== 'visible').length; }); expect(cut).toBe(0);
    const f = info.outputPath('r.pdf'); fs.writeFileSync(f, await page.pdf({ preferCSSPageSize: true, printBackground: false }));
    const meta = execFileSync('pdfinfo', [f]).toString(); expect(meta).toMatch(/Page size:\s+288(\.\d+)? x 432(\.\d+)? pts/); const n = +/Pages:\s+(\d+)/.exec(meta)[1]; if (pages) expect(n).toBe(pages); else expect(n).toBeGreaterThan(1);
    const text = execFileSync('pdftotext', ['-layout', f, '-']).toString(), flat = text.replace(/\s+/g, '').toUpperCase(); const has = s => expect(flat).toContain(String(s).replace(/\s+/g, '').toUpperCase());
    const peso = c => (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2 });
    for (const s of ['Tikoy Espasol', 'Order Receipt', o.orderNumber, 'December 20, 2026', '2:05 PM', 'TOTAL:', peso(o.totalCentavos)]) has(s);
    for (const l of o.lines) { has(peso(l.priceCentavos)); has(peso(l.costCentavos)); has(l.quantity.toLocaleString('en-US')); } if (o.lines.length < 11 && !name.includes('long product')) for (const l of o.lines) for (const w of l.name.split(' ')) has(w);
    if (!name.includes('long customer')) has(o.customerName); expect(flat.includes('ADDRESS:')).toBe(o.customerAddress !== ''); expect(flat).not.toMatch(/DASHBOARD|ORDERHISTORY|SETTINGS|PREVIEW/);
    for (const p of text.split('\f').slice(0, n)) expect(p.trim()).not.toBe('');
    // The black frame: unbroken on all four sides of every sheet, with even margins.
    for (let i = 1; i <= n; i++) { const img = execFileSync('pdftoppm', ['-r', '254', '-gray', '-f', i, '-l', i, f], { maxBuffer: 1e8 }); const head = /^P5\s(\d+)\s(\d+)\s255\s/.exec(img.subarray(0, 40).toString('latin1')), W = +head[1], H = +head[2], px = img.subarray(head[0].length); const dark = (x, y) => px[y * W + x] < 110;
      const col = x => { let k = 0; for (let y = 0; y < H; y++) k += dark(x, y); return k / H; }, row = y => { let k = 0; for (let x = 0; x < W; x++) k += dark(x, y); return k / W; };
      let l = 0, r = W - 1, t = 0, b = H - 1; while (l < W && !col(l)) l++; while (r > 0 && !col(r)) r--; while (t < H && !row(t)) t++; while (b > 0 && !row(b)) b--; const mm = [l, W - 1 - r, t, H - 1 - b].map(v => v / 10); for (const m of mm) { expect(m).toBeGreaterThan(4.5); expect(m).toBeLessThan(5.9); }
      expect(col(l + 1)).toBeGreaterThan(0.92); expect(col(r - 1)).toBeGreaterThan(0.92); expect(row(t + 1)).toBeGreaterThan(0.89); expect(row(b - 1)).toBeGreaterThan(0.89); }
    // Every word must sit inside the 288 x 432 pt sheet.
    const box = execFileSync('pdftotext', ['-bbox', f, '-']).toString(); for (const m of box.matchAll(/<word xMin="([\d.-]+)" yMin="([\d.-]+)" xMax="([\d.-]+)" yMax="([\d.-]+)"/g)) { expect(+m[1]).toBeGreaterThanOrEqual(24); expect(+m[3]).toBeLessThanOrEqual(264); expect(+m[2]).toBeGreaterThanOrEqual(15.5); expect(+m[4]).toBeLessThanOrEqual(412); }
  });
test('printing a page with no receipt open prints a notice, not the dashboard', async ({ page }, info) => { await seed(page); const f = info.outputPath('n.pdf'); fs.writeFileSync(f, await page.pdf({ preferCSSPageSize: true })); const t = execFileSync('pdftotext', [f, '-']).toString(); expect(t).toContain('No receipt is open'); expect(t).not.toContain('Overall sales'); });
