# Tikoy Espasol POS: QA and device report (24 December 2026)

All results are from emulated screens and desktop browser engines. **No physical phone, tablet or printer was used.**

## Bugs found and fixed

| # | Severity | Bug | Cause | Fix |
|---|---|---|---|---|
| 1 | Critical | "Something went wrong" on every page change in current Chrome | `useEffect(() => window.scrollTo(0, 0), [pathname])` returns a value. `scrollTo` now returns a Promise, which React then calls as a cleanup function | `useEffect(() => { window.scrollTo(0, 0) }, [pathname])` |
| 2 | High | One damaged saved order or draft locked the whole app | Stored records were used without checks | Damaged records are skipped, counted in a dashboard warning and never deleted. A damaged draft starts a new order |
| 3 | Low | Settings showed the old "next order" number after a restore | Read only once | Read again when orders change. Later removed with the counter itself |
| 4 | Low | Price field hidden behind the keyboard on small phones held sideways | Fixed dialog header and footer | The whole dialog scrolls on very short screens |
| 5 | Low | Date fields clipped at 320 px; app tiny on 4K at 100% scaling | Fixed sizes | Less padding; larger text from 2400 px wide |

Added: bordered receipt on 1/4 A4 paper, 105 x 148.5 mm portrait, 4 mm margins (0.35 mm black frame, 4 mm padding, dividers, boxed total), the same in preview and print. The header has the circular logo, tagline, Facebook, contact and address, with purple and gold accents.

The original source was not available, so these fixes were made in the built files. **Apply them to the source before the next build, or that build will bring the bugs back.**

## Test totals (final build)

| Run | Passed | Failed | Not tested |
|---|---|---|---|
| Chromium 159, functions, receipts, order references and welcome screen | 111 | 0 | 0 |
| Chromium 159, 30 devices, both orientations for touch devices | 132 | 0 | 0 |
| Live site, https://tikoy-espasol.netlify.app, functions, receipts and welcome screen | 92 | 0 | 0 |
| Firefox 162 | 12 | 0 | 0 |
| WebKitGTK 2.52 (Safari's engine family) | 11 | 0 | 1 (its test driver cannot print) |

## QA results

| Category | Status | Findings |
|---|---|---|
| POS functions | Pass | Create, edit, remove, clear, validation, full cashier shift with and without address |
| Product management | Pass | Add, edit, delete, refresh; negative, zero, blank, text and 3-decimal prices refused |
| Automatic calculations | Pass | Case A 800.00, case B 550.00, case C; whole centavos, so no rounding errors. Zero quantity returns to the last valid one |
| Receipt printing | Pass (PDF) | 1, 3, 10 and 40 products, long names and addresses. Physical printer NOT TESTED |
| 1/4 A4 paper layout | Pass (PDF) | Style asks for exactly 105 x 148.5 mm; Chromium's PDF rounds it to 105.2 x 148.5 mm. Frame equally thick on all four sides, no blank pages. About 17 one-line items fit on one sheet, then it continues on the next |
| Other paper in the printer | Pass (PDF) | A6 fits. On A4 or Letter the receipt stays full size on one page |
| Print Receipt | Pass | Print window opens in about 0.1 s with only the receipt in it. A reprint weeks later is identical, date and time included |
| Logo and business details | Pass (PDF) | One logo per receipt, 18 to 32 mm wide by item count, not stretched, over 300 dpi. In place when the print window opens, works offline, and a missing logo file leaves no broken picture. No text under 7 pt |
| Order references | Pass | See below |
| Optional address | Pass | Line appears only when given |
| Date and time | Pass | Asia/Manila even on a device set to New York; old receipts keep their date |
| Order history | Pass | Search, dates, status, delete, reprint; old prices unchanged |
| Data persistence | Pass | Reopen, backup and restore, blocked storage, failed save, damaged data |
| Light and dark mode | Pass | WCAG AA text contrast on every page |
| Mobile, tablet, desktop | Pass (emulated) | See below |
| Security | Pass | CSP active, markup shown as text, triple tap saves once, repeat order asks first |
| Performance | Pass | 5,000 orders and 200 products: reload 0.4 s, each page about 0.1 s |
| Netlify deploy | Pass | No build step. HTTPS, routing, assets, headers, install files and offline use pass on the live site |
| Vitest / React Testing Library | NOT TESTED | They need the original source. Playwright covers the same areas |

## Order references

New orders get 8 random letters from `crypto.getRandomValues`. The code is checked against every stored order, old code and deleted code, and saved in the same database transaction.

| Test | Result |
|---|---|
| 10,000 codes from the shipped generator | All unique, A to Z only, every letter equally likely |
| 1,000 orders saved through the app's own screens | 1,000 unique codes, no pattern in their order |
| Forced duplicate | Caught, another code made |
| Two windows saving at the same moment | Different codes |
| Deleted order | Its code is never given out again on that device |
| Status change, reload, reprint | Code unchanged |
| Receipt text | No order count, internal ID or sequence |
| Orders from before this change | Keep their TE- number, so reprints match the paper receipt |
| Backup and restore | Codes kept. If a different order on the device has the same one, the restored order gets a new code and can still be found by the old one |
| Save time with 5,000 orders | About 0.3 s |

The app has no sync between devices. Backup and restore is the only way orders move.

## Device results (Chromium emulation)

| Category | Sizes | Responsive | Functional | Physical device |
|---|---|---|---|---|
| Small Android | 320x640, 360x640 | Pass | Pass | NOT TESTED |
| Standard and large Android | 375x812, 393x873, 412x915, 430x932, 360x840 | Pass | Pass | NOT TESTED |
| iPhone | SE 375x667, 390x844, 393x852, Pro Max 430x932 | Pass | Pass | NOT TESTED |
| Android tablet | 600x960, 800x1280, 800x1340, 834x1194 | Pass | Pass | NOT TESTED |
| iPad | 768x1024, 820x1180, 1024x1366 | Pass | Pass | NOT TESTED |
| Laptop | 1366x768, 1280x800, 1512x982, 1536x864, 1920x1080 | Pass | Pass | NOT TESTED |
| Desktop | 1280x720, 1366x768, 1440x900, 1600x900, 1920x1080, 2560x1440 | Pass | Pass | NOT TESTED |
| 4K | 3840x2160 | Pass | Pass | NOT TESTED |

Every phone and tablet was tested in portrait and landscape.

## Browsers

| Browser | Result |
|---|---|
| Chrome | Pass on Chromium 159 |
| Edge, Samsung Internet | NOT TESTED themselves. Both are built on Chromium |
| Firefox 162 | Pass, including a 105 x 148.5 mm PDF |
| Safari | NOT TESTED itself. WebKitGTK passes; printing and iOS are not covered |

## Welcome screen (added 24 December 2026)

Shown once per browser, for 10 seconds, then the dashboard. Remembered in `localStorage` as `tikoyEspasol_introSeen_v1`; change `v1` in both the app bundle and `theme-init.js` to show it again.

| Test | Status | Findings |
|---|---|---|
| 1. First visit | Pass | 10.03 s on screen, 0.7 s fade, then the dashboard with no click |
| 2. Refresh in normal use | Pass | Every page stays where it was; data kept |
| 3. Close and reopen the browser | Pass | Straight to the dashboard |
| 4. Refresh during the welcome screen | Pass | Straight to the dashboard |
| 5. Mobile and desktop | Pass (emulated) | 25 screen sizes: whole picture, right proportions, nothing cut off |
| 6. Netlify | Pass | Same tests on the live site |
| Storage blocked or full | Pass | Skips the welcome screen, no crash |
| Picture cannot load | Pass | Name and welcome message shown as text |
| Firefox 162, WebKitGTK 2.52 | Pass | First launch and refresh. WebKitGTK uses the WebP copy |

The artwork is shown at full resolution, compressed from about 2.4 MB to about 0.4 MB.

## Known limits

- Paper size, margins and borderless options depend on the printer and phone. Print the test receipt from Settings first.
- Totals near 1 billion pesos wrap inside the dashboard boxes.
- Netlify's free plan adds a badge script to the live page. The app's security policy blocks part of it, which logs a harmless console message.
- Data lives in one browser on one device. Download backups often.

Run again: `cd tests && npm install && npx playwright install chromium && npm test` (needs `pdfinfo`, `pdftotext` and `pdftoppm` from poppler-utils).
