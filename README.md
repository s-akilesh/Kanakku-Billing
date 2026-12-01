# Kanakku Billing (கணக்கு பில்லிங்)

Billing and money book for the vegetable trade (import / export), with Tamil and English screens.

## For the shop PC
1. Install **Node.js 22.13 or newer** once (https://nodejs.org).
2. Double-click **`start.bat`**. The first run installs and builds (about a minute). After that it opens the app in the browser at http://localhost:4321.
3. Keep the black window open while working. Close it to stop.

All data stays on this PC in `data/` (`billing.db` + `uploads/`). Use **Settings → Download backup** every week.

## Features
- **I Gave Money / I Got Money / Expense**: who, how much, for what, when, due date for repayment, payment mode, photos/files.
- **Loads**: goods, quantity, quality grade, route, vehicle, driver. Status steps (bought → quality checked → loaded → on the way → delivered → closed), tracking updates with driver change, and profit/loss per load.
- **Bills**: items, extra charges, discount, money received now, printable invoice with amount in words.
- **To Collect**: everyone who owes money, late ones highlighted, with Call and Money-received buttons.
- **People**: account ledger with running balance for each person.
- **Buy from Farmer (purchase bills)**: different farmers and rates per load, deductions (commission, coolie, weight loss), deduct the farmer's advance, part payments, and a **We must pay** list.
- **Loans**: bank, private and partner money with monthly or yearly interest (simple interest, accrued daily; repayments pay interest first). Link a loan to a load so its interest counts as that load's cost.
- **Load P&L and settlement**: sales − bad debt − goods cost − expenses − interest = net profit/loss, a quantity check (bought vs sold, wastage, average buy/sell rate), then settle the load with partner profit shares or a loss reason.
- **Bad debt write-off** on a sale bill when a buyer will not pay.
- **Cash & Bank book**: cash payments go to the Cash book, UPI / bank / cheque to the Bank book (loans and repayments included). Opening balances in Settings, daily money in/out/closing, and a **cash count** that compares the cash box with the book.
- **Reports** for any period: P&L (with loan interest for that period), month by month, profit by vegetable, farmer and buyer summaries, and how long dues are pending. Each table downloads to Excel; the page prints or saves as PDF.
- **WhatsApp**: send a bill, a farmer's purchase summary, or a payment reminder in one tap.
- **Market rates**: record daily rates per vegetable and market, with change since last time and a trend line.
- **Sign-in with PIN**: the first run asks for the owner's name and PIN. The owner adds staff in **Users**. Staff can enter purchases, bills, payments and loads, but cannot see reports, loans, the cash book or settings, and cannot delete. Five wrong PINs lock that user for 5 minutes.
- **Activity log**: every add, change, delete and sign-in is recorded with who and when (PINs are never stored in the log).
- **Backups**: one automatic backup per day (the last 14 are kept in `data/backups`), **Back up now**, download any backup, and restore from a backup or an uploaded file. A safety copy is taken before every restore. Photos and files in `data/uploads` are not inside the database backup; copy that folder too.
- **Bill designs** (owner): design how sale bills, farmer purchase slips and receipts/payment vouchers print. **Easy mode**: layout (Classic / Modern / Compact), paper (A4, A5, 80 mm thermal roll), print language (Tamil, English or both), colour, text size, title, and switches for each part of the page. **Advanced mode**: HTML/CSS with placeholders (`{{party.name}}`, `{{money total}}`, `{{#each items}}`, `{{words total}}` …); start from the easy design and change anything. Live preview with sample or real data; pick a default design per document. Printing uses the browser, so Tamil prints correctly and "Save as PDF" works. Designs run in a sandboxed frame — no scripts.
- **Search** everything with the search box or **Ctrl+K**; **shop logo** on printed bills; one loan can be shared by several loads (interest split by amount).

## Tech stack
| Layer | Choice |
|---|---|
| Language | TypeScript |
| Repo | npm workspaces monorepo |
| Web UI | React 18 + Vite, **MUI (Material UI)**, Google **Material Icons (Rounded)** |
| Fonts | Inter + Noto Sans Tamil (Google fonts, bundled, works offline) |
| Data | TanStack Query, React Router, i18next (ta / en) |
| Server | Fastify + Node built-in SQLite (`node:sqlite`), zod validation |
| Mobile (planned) | Capacitor wrapping `apps/web` |

```
apps/
  server/   Fastify API, bundled to apps/server/dist/server.js; also serves the built web app
  web/      React + MUI app (src/pages, src/components, src/i18n, src/theme.ts)
packages/
  shared/   types, zod schemas, constants, money/date helpers used by both
data/       database + uploaded files (not in git)
```

## Developer commands
```powershell
npm install          # once
npm run dev          # API on :4321 + Vite dev server on :5173 (hot reload)
npm test             # automated tests: interest maths, full trade flow, permissions, backup/restore
npm run build        # typecheck, run tests, build web + bundle server
npm start            # run the built app on :4321
```
- All screen text is in `apps/web/src/i18n/en.ts` and `ta.ts`.
- Colours and component styles are in `apps/web/src/theme.ts`.
- Environment: `PORT` (default 4321), `BILLING_DATA` (data folder), `OPEN_BROWSER=1`.
- The server listens on 127.0.0.1 only. Phones and other PCs cannot reach it until a sync server is added.
