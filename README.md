# PaySplit

Salary-splitting app: Next.js + TypeScript + PostgreSQL (Prisma), with Paystack (accounts and payouts) and Dojah (identity checks).

## A. Run it on your computer

You need **Node.js 20 or newer** (`node -v`) and a free **Neon** database (neon.tech).

1. Open a terminal in this folder. Avoid folders synced by OneDrive: they slow or break `npm install`. `C:\dev\paysplit` is a good place.
2. Copy `.env.example` to a new file named exactly `.env` and fill in the three lines at the top:
   - `DATABASE_URL`: your Neon connection string (in Neon, click **Connect**, switch **Connection pooling** off, copy the string).
   - `AUTH_SECRET`: run `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` and paste the result.
   - `APP_URL`: `http://localhost:3000`
3. Install and create the tables:
   ```
   npm install
   npx prisma migrate dev --name init
   ```
   If it says the database has drift or old migrations, run `npx prisma migrate reset` (type `y`; it deletes TEST data) and then the command above again.
4. Start it: `npm run dev`, then open http://localhost:3000.
5. Sign up. The 6-digit code is **printed in the terminal** (no email is sent until you set `RESEND_API_KEY`).

### Test in this order

1. `npm test`: unit tests pass; the database tests are skipped unless `DATABASE_URL` points at a throwaway database (they wipe all data).
2. Sign up, verify, open the Dashboard (empty state).
3. Log out, try **Forgot password** (the link prints in the terminal).
4. Settings: change your name, the notification switches, your password.
5. To skip identity verification while testing: `npx prisma studio` (in a second terminal), open **User**, set `kycStatus` to `APPROVED`, and click **Save**.
6. Seed a test user: sign up as `paysplit.test@example.com`, then run `npm run seed` (needs `PAYSTACK_SECRET_KEY` = a **test** key).
7. Admin: sign up a second account, set `isAdmin` to true in Prisma Studio, sign in at `/admin/login`, open **Manage Users**, and **Pay salary** to the test user.
8. As the test user check the Dashboard, Transactions (receipt, CSV and PDF), Destinations and Split Rules (Run Now).

### If Paystack blocks you (common on new accounts)

- `Dedicated NUBAN is not available for your business`: ask support@paystack.com to enable it. Until then set `DEV_FAKE_SALARY_ACCOUNT="true"` in `.env` for a PRETEND salary account.
- `You cannot initiate third party payouts as a starter business`: upgrade your Paystack business. Until then set `DEV_FAKE_PAYOUTS="true"` to PRETEND transfers succeed.
- Both flags only work with a **test** key and are ignored in production. No real money moves.

### Webhooks (real Paystack and Dojah events)

Run `ngrok http 3000` and use the public address it prints:

- Paystack (test webhook URL): `https://YOUR-ADDRESS/api/webhooks/paystack`
- Dojah (KYC Widget subscription): `https://YOUR-ADDRESS/api/webhooks/dojah/kyc`, and put that subscription's secret in `DOJAH_WEBHOOK_SECRET`.
  Open the app at `localhost:3000`, not at the ngrok address. The free ngrok address changes each time you restart it.

## B0. Assessment / demo deployment (use this one for submission)

For an assessment the mentors need a live link where every feature can be tried **without real money and without provider approvals**. Use **sandbox (test) keys, never live keys**, plus **demo mode**.

Why test keys: live keys move real money, and a new Paystack account (Starter business) cannot create salary accounts or send payouts anyway. Test keys are safe for anyone to use.

What `DEMO_MODE="true"` does (it only works with a `sk_test_` Paystack key):

- shows the email verification code and password-reset link on screen, so no email service is needed;
- adds a "Skip verification (demo mode)" button on the KYC page;
- simulates the Paystack features a new account lacks (salary account numbers, payouts to beneficiaries), so Run Now, receipts and statements all work. No real money moves.

Steps:

1. Follow section B below (GitHub, Neon, Vercel), with these environment variables on Vercel:
   `DATABASE_URL`, `AUTH_SECRET` (new random), `APP_URL` (your Vercel address), `PAYSTACK_SECRET_KEY` (**sk*test*...**), `DEMO_MODE` = `true`.
   Resend, Dojah and webhooks are optional in demo mode.
2. Create the demo accounts once, from your computer, against the SAME database:
   ```
   $env:DATABASE_URL="YOUR-DEPLOYED-DATABASE-STRING"
   npm run seed:demo
   ```
3. In Vercel > Settings > **Deployment Protection**, make sure your production domain is NOT password-protected, or mentors will be asked to log in to Vercel.
4. Open the live link yourself and run the checklist below before submitting.

Give the mentors the link plus these logins:

- User: `demo@paysplit.demo` / `Demo@12345` (has wallets, rules and a past salary already)
- Admin (`/admin/login`): `admin@paysplit.demo` / `Admin@12345`
- Or they can sign up fresh: the code appears on screen, then use "Skip verification (demo mode)".

Mentor checklist: sign up and verify (code on screen) > skip KYC > set expected salary date > create a wallet and a beneficiary (bank lookup) > create and activate a rule > as admin, Pay salary to the user > watch the automatic split > Run Now > Transactions (open one, download receipt, export CSV/PDF) > Settings (profile, notifications, password) > forgot password > admin overview and user detail.

Keep the demo passwords out of any real system: this database is for the assessment only.

## B. Deploy it (Vercel + Neon)

**Do not use real customers' money until:** your Paystack business is upgraded (accounts and payouts work), the end-to-end tests pass against a real test database, and you have taken compliance advice. Deploy a **staging copy with test keys** first.

1. Push this folder to a **private** GitHub repository. Include `prisma/migrations`. `.env` is already ignored.
2. In Neon create a **new, separate** database for production (choose the region nearest your users, e.g. London). `vercel.json` runs the app in London (`lhr1`); change that code if you pick another region.
3. Create the tables in it, from your computer. In PowerShell:
   ```
   $env:DATABASE_URL="PRODUCTION-DIRECT-CONNECTION-STRING"
   npx prisma migrate deploy
   ```
4. At vercel.com click **Add New > Project**, import the repository.
5. Add environment variables (Settings > Environment Variables):
   | Name | Value |
   |---|---|
   | `DATABASE_URL` | Production Neon string. For the running app use the **pooled** string with `&pgbouncer=true&connect_timeout=15` added |
   | `AUTH_SECRET` | A NEW random string (never reuse your local one) |
   | `APP_URL` | Your production address, e.g. `https://yourapp.com` (reset links use it) |
   | `PAYSTACK_SECRET_KEY` | `sk_test_...` for staging, `sk_live_...` for live |
   | `DOJAH_APP_ID`, `DOJAH_PUBLIC_KEY`, `DOJAH_WIDGET_ID`, `DOJAH_WEBHOOK_SECRET` | Production values from Dojah |
   | `RESEND_API_KEY`, `EMAIL_FROM` | e.g. `PaySplit <no-reply@yourdomain.com>` on a domain verified in Resend |
   | `CRON_SECRET` | A random string |
   | `NEXT_PUBLIC_SUPPORT_EMAIL` | Optional |
   Do NOT set the `DEV_FAKE_...` variables. In production the app refuses to start sending email without `RESEND_API_KEY` (so codes never reach server logs).
6. Click **Deploy**. Then add your domain in Vercel (HTTPS is automatic).
7. Point the services at it:
   - Paystack: `https://yourapp.com/api/webhooks/paystack` (live webhook URL)
   - Dojah: a production KYC webhook to `https://yourapp.com/api/webhooks/dojah/kyc`
   - Resend: verify your sending domain.
8. Smoke test: sign up (real email), log in, open the Dashboard. Make the first admin with `npx prisma studio` pointed at the production database (`isAdmin` = true).

Scheduled jobs (`vercel.json`): payout check daily and monthly summaries. The free Vercel plan allows only daily jobs; for every 5 minutes use the Pro plan or an outside scheduler (e.g. cron-job.org) calling `/api/cron/payouts` with the header `Authorization: Bearer YOUR_CRON_SECRET`.

## C. Troubleshooting

- `PrismaClient` / `@prisma/client` errors: `npx prisma generate`, then restart.
- Prisma schema errors mentioning `url`: you installed Prisma 7. Run `npm install prisma@6 @prisma/client@6`.
- Pages slow (2 to 6 seconds) or "transaction already closed": your database is far away. Use a closer region and the direct connection.
- Sent back to the landing page: you are logged out.
- Bank list or account lookup fails: `PAYSTACK_SECRET_KEY` is missing or not a test key.
- Port 3000 busy: `npm run dev -- -p 3001` and set `APP_URL` to match.
- Test pay-ins (admin) only work with a Paystack TEST key, by design.
