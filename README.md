# PaySplit

A full-stack payment and split-payment web application built with **Next.js**, **TypeScript**, **Prisma**, and **PostgreSQL**, featuring session-based authentication, dashboard and transaction views, beneficiary and wallet management, numeric validation, and verification webhooks.

**Live Demo:** [https://paysplit-project-c9zm.vercel.app/]

### Demo / Mentor Access

A dedicated test account is provided for evaluation purposes (contains no real funds or personal data):

- **User Email:** `demo@paysplit.demo`
- **Password:** `Demo@12345`
- **Admin Email:** `admin@paysplit.demo`
- **Password:** `Admin@12345`

Alternatively, you can register a new account from the sign-up screen and walk through the core flow on `/dashboard` and `/transactions`.

---

## Overview

PaySplit enables authenticated users to manage wallets and beneficiaries, validate and execute split/payment transactions, and track transaction history through a responsive web dashboard. Identity verification events are processed asynchronously via a dedicated backend webhook endpoint.

### Key Features

- **Session-Based Authentication:** Protected dashboard and transaction routes with server-side session validation.
- **Dashboard & Transactions Views:** Real-time overview of balances and activity (`/dashboard`) alongside a structured transaction log (`/transactions`).
- **Wallets & Beneficiaries:** Relational data modeling for user wallets, saved beneficiaries, and transaction records.
- **Strict Numeric & Input Validation:** Client- and server-side validation on monetary inputs to prevent malformed or out-of-range values before database persistence.
- **Verification Webhooks:** Dedicated API webhook route to ingest and process third-party verification callbacks.

---

## Tech Stack

- **Framework & Language:** Next.js, React, TypeScript
- **Database & ORM:** PostgreSQL (Neon), Prisma ORM
- **Styling:** Tailwind CSS
- **Verification:** Dojah Identity Verification & Webhooks
- **Hosting:** Vercel

---

## Project Structure

```text
├── prisma/
│   └── schema.prisma         # Database schema (User, Wallet, Beneficiary, Transaction, etc.)
├── src/                      # Application source (or app/ depending on router layout)
│   ├── app/                  # App Router pages (/dashboard, /transactions) & API routes (/api/...)
│   ├── components/           # Reusable UI components (DashboardView, forms, modals)
│   └── lib/                  # Prisma client, session helpers, validation utilities
├── .env.example              # Environment variable template (no real secrets)
├── package.json
└── README.md
```

---

## Setup

### Prerequisites

- **Node.js** v18 or higher (v20 LTS recommended)
- **npm** (or `yarn` / `pnpm`)
- **PostgreSQL** database (local instance or hosted, e.g., Neon)

### Installation

1. **Clone the repository:**

   ```bash
   git clone [https://github.com/Belaujr/paysplit-project.git]
   cd paysplit-project
   ```

2. **Install dependencies:**

   ```bash
   npm install
   ```

3. **Set up environment variables:**
   Copy `.env.example` to `.env` and populate the required values:

   ```bash
   cp .env.example .env
   ```

   Required variables:

   ```env
   DATABASE_URL="postgresql://USER:PASSWORD@HOST/DB?sslmode=require"
   AUTH_SECRET="a-random-string-of-at-least-32-characters"
   APP_URL="http://localhost:3000"
   # ---------- Dojah (Developers > API keys, and your published EasyOnboard widget) ----------
   DOJAH_APP_ID=""
   DOJAH_PUBLIC_KEY=""
   DOJAH_WIDGET_ID=""
   DOJAH_WEBHOOK_SECRET=""

   # ---------- Email, option 1: SMTP (e.g. ZeptoMail). Fill ALL of these using the exact values from your provider ----------
   SMTP_HOST=""          # ZeptoMail: smtp.zeptomail.com
   SMTP_PORT=""          # 465 (SSL) or 587 (TLS). Defaults to 587
   SMTP_USER=""          # ZeptoMail: usually the word emailapikey. Use what your provider gave you
   SMTP_PASS=""          # the SMTP password / send-mail token
   EMAIL_FROM=""         # must be on your verified sending domain, e.g. PaySplit <no-reply@talentnation.ai>

   #---------- Email, option 2: Resend (used only when SMTP_HOST is empty) ----------
   RESEND_API_KEY=""
   #With neither set, emails print in the terminal (development only).


    #-----Paystack (use TEST keys, which start with sk_test_)
    PAYSTACK_SECRET_KEY=""
    #-----Only while Paystack hasn't enabled Dedicated NUBAN for you: makes a PRETEND salary account for local testing (test keys only, never in production)
    DEV_FAKE_SALARY_ACCOUNT="true"
    #-----Only while Paystack blocks payouts for your Starter business: PRETENDS beneficiary transfers succeed (test keys only, never in production)
    DEV_FAKE_PAYOUTS="true"

   ```

4. **Generate Prisma Client and apply database schema:**
   ```bash
   npx prisma generate
   npx prisma migrate dev
   ```
   _(If your database already exists without migration history, use `npx prisma db push` instead.)_

---

## How to Run

### Local Development

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Production Build

```bash
npm run build
npm run start
```

### Walkthrough / Testing Notes

1. Register or sign in with a test user account.
2. Navigate to `/dashboard` to view wallet state and initiate a transaction or split.
3. Test input validation by submitting empty, non-numeric, or negative amounts.
4. Visit `/transactions` to inspect recorded transaction history.

---

## Overview of Approach

### Architecture

PaySplit uses a full-stack Next.js architecture where UI views (`DashboardView`, `/transactions`) communicate with typed server endpoints backed by Prisma and PostgreSQL. Centralizing database access through a singleton Prisma client avoids connection exhaustion in serverless environments like Vercel.

### Engineering Decisions & Trade-offs

- **End-to-End Type Safety:** Pairing TypeScript with Prisma-generated types ensures schema changes propagate directly to API handlers and UI components, reducing runtime mismatches.
- **Validation Before Persistence:** Monetary inputs are sanitized and validated via regex/numeric checks prior to mutating wallet or transaction records, preventing partial or invalid state updates.
- **Webhook-Driven Verification:** Instead of polling external verification APIs on the client, verification status updates are received through a backend webhook route, keeping secret keys off the client and decoupling verification latency from user navigation.
- **Trade-offs:** Server-side session cookies simplify revocation and route protection compared to stateless tokens, while serverless hosting on Neon + Vercel keeps infrastructure zero-cost for prototyping at the trade-off of occasional cold starts after idle periods.
