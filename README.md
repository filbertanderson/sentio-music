# Sentio Music

Online instrument store on Cloudflare (Worker + D1), free tier, deployed from GitHub.
Status: Phase 0 (foundation) and Phase 1 (admin login, admins, roles) are done. The storefront is a placeholder.

## First-time setup (about 20 minutes)

Needs: Node.js 20+, Git, a free Cloudflare account, a GitHub account.

1. **Put the code on GitHub.** Create an empty repo named `sentio-music`, then in this folder:
   `git init && git add . && git commit -m "Phase 0-1" && git branch -M main`
   `git remote add origin https://github.com/YOUR-USERNAME/sentio-music.git && git push -u origin main`
2. `npm install`
3. `npx wrangler login` (opens a browser to sign in to Cloudflare)
4. `npx wrangler d1 create sentio-music-db` then copy the `database_id` it prints into `wrangler.toml`.
5. `npm run db:remote` (creates all tables and the 2 starting roles)
6. Create the first IT Admin:
   `node scripts/make-admin.mjs yourusername "Your Name" "a-long-password"`
   `npx wrangler d1 execute sentio-music-db --remote --file seed/first-admin.sql`
   Then delete `seed/first-admin.sql`.
7. `npx wrangler deploy` and note the URL it prints (`https://sentio-music.<your-subdomain>.workers.dev`).
8. **Hash test:** open `<your-url>/__hashtest`. You should see `{"ok":true}`. Then open `<your-url>/admin/login` and log in. You will be asked to set a new password.
   If the page shows Cloudflare error 1102 (CPU limit), stop and tell your IT team. Do not continue.
9. In `wrangler.toml` set `HASH_TEST = "0"` and run `npx wrangler deploy` again.

## Auto-deploy from GitHub

In the Cloudflare dashboard open Workers & Pages, select `sentio-music`, then Settings, Builds, Connect to Git, and pick your repo and the `main` branch.
Menu names can differ slightly between dashboard versions.
Build command: `npm install`. Deploy command: `npx wrangler d1 migrations apply sentio-music-db --remote && npx wrangler deploy`.
After this, every push to `main` updates the live site and applies new database migrations.

## Local testing

`npm run db:local`, run the make-admin script and execute the SQL with `--local` instead of `--remote`, then `npm run dev`.

## How to customize later

- Store name, session length, lockout rules, admin menu: `src/config.ts`.
- Runtime values (bank info, QRIS image, order expiry, payment-proof switch): the `settings` table.
- New permission or role: add a row to `permissions` in a new migration, or create roles in the CMS.
- New database field or table: add `migrations/0002_xxx.sql` (never edit `0001`), then run `npm run db:remote`.
- New admin page: add a file in `src/routes/admin/`, mount it in `src/index.ts`, add a line to `adminMenu`.

## Export your data

`npx wrangler d1 export sentio-music-db --remote --output backup.sql`

## Phase 2: products (added)

Files: `src/routes/admin/products.ts`, `seed/dummy-products.sql`, `public/placeholder.svg`, plus small edits to `src/config.ts` and `src/index.ts`.
Load dummy data: `npx wrangler d1 execute sentio-music-db --remote --file seed/dummy-products.sql`, then `npx wrangler deploy`.
Permissions: `product.view` sees the list, `product.edit` changes details/stock/brands/categories and creates products (creating also needs `product.edit_price`), `product.edit_price` changes prices, `product.edit_images` changes images.

## Phase 3: storefront (added)

Files: `src/routes/store/home.ts` (home, catalog, product page, search, cart), `src/views/store-layout.ts`, `src/store/text.ts`.
Customer-facing language: `storeLang` in `src/config.ts` ('id' or 'en'). Every customer-facing word is in `src/store/text.ts`.
No database change in this phase. Deploy with `npx wrangler deploy`.

## Phase 4: checkout and orders (added)

New: `migrations/0002_phase4_checkout.sql` (run `npm run db:remote` BEFORE deploying), `src/services/shop.ts`, `src/routes/store/checkout.ts`,
`src/routes/admin/orders.ts`, `promos.ts`, `settings.ts`, `src/store/checkout-text.ts`, `public/qris-dummy.svg`.
Flow: cart > checkout (guest) > order page with QRIS/bank details > customer taps "I have paid" or sends proof by WhatsApp > admin marks payment received > processing > shipped (tracking number) > completed.
Stock is reserved when the order is placed and returned if the order is cancelled or unpaid past the expiry time.
Set your real bank details, QRIS image, WhatsApp number and shipping rates in Admin > Settings. Shipping rates installed by the migration are DUMMY.

## Phase 5: operations dashboard (added)

New: `migrations/0003_phase5_operations.sql` (run `npm run db:remote` BEFORE deploying), `src/routes/admin/dashboard.ts` (dashboard at /admin + CSV exports),
`src/services/report-sql.ts`, `src/services/traffic.ts`. Changed: `orders.ts` (follow-up, notes, edit), `shop.ts` (WhatsApp messages), `protected.ts`, `index.ts`.
Permissions added: `order.note` (notes and follow-up log) and `order.edit` (edit delivery details). Give them to other roles under Admin > Roles & permissions.
Traffic: page views are logged without IP addresses (daily-changing one-way visitor hash) and deleted after 90 days. Mention analytics in your privacy policy.

## Phase 6: front-page campaigns (added)

New: `migrations/0004_campaigns.sql` (run `npm run db:remote` BEFORE deploying), `src/routes/admin/campaigns.ts` (Admin > Campaigns),
`src/services/campaigns.ts` (carousel), `src/services/campaign-sql.ts`, `src/routes/store/campaigns.ts` (banner click counter at /c/:id).
Changed: `src/routes/store/home.ts` (carousel above the hero; the hero is hidden while a campaign is live), `src/index.ts`, `src/services/traffic.ts`, `src/store/checkout-text.ts`.
Add the menu line in `src/config.ts`: { label: 'Campaigns', href: '/admin/campaigns', permission: 'campaign.view' }
Permissions: `campaign.view` and `campaign.manage` (given to IT Admin and Pricing & Promo Staff).
