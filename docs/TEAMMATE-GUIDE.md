# PropRMS — Teammate Setup Guide

**Cloud-Based Property Rental Management System with Tenant Analytics**
ITS200-1 — Thesis 3 | Mapúa University – Makati
Team: Del Rosario · Sampoleo · Mirchandani

---

## Overview

The system is fully built. All 9 development phases plus auth enhancements are complete. You do **not** need to create or configure any cloud service — TiDB Cloud, Firebase, Google Cloud Storage, MailerSend, and Documenso are all already live. You just need to complete the checklist below, then run one command.

---

## Before You Touch Anything — Full Checklist

Go through every item here **before** running `npm run dev`. Skipping any one of them will cause the server to fail.

- [ ] Node.js 18 or higher installed (`node -v` to check)
- [ ] Git installed and repo cloned
- [ ] `.env` file received from Rensho and placed in project root
- [ ] GCS credentials set up — gcloud installed, `gcloud auth application-default login` run, and Rensho has added your Google account to IAM
- [ ] `npm install` run successfully

---

## Step 1 — Prerequisites

### Node.js (required)

Check if you have it:
```bash
node -v
```

You need **v18 or higher**. If not installed, download from [nodejs.org](https://nodejs.org) (LTS version).

### Git (required)

Check if you have it:
```bash
git --version
```

If not installed, download from [git-scm.com](https://git-scm.com).

---

## Step 2 — Clone the Repository

```bash
git clone https://github.com/<repo-url>/property-rental-management-system.git
cd property-rental-management-system
```

If you already cloned it before, get the latest from the `rence` branch:

```bash
git fetch origin
git checkout rence
git pull origin rence
```

---

## Step 3 — Get the `.env` File from Rensho

Ask Rensho to send you the `.env` file privately (chat, email, or USB — never via GitHub). Place it in the project root — the same folder that has `package.json`.

```
property-rental-management-system/
├── .env           ← put it here
├── package.json
├── backend/
├── frontend/
└── ...
```

> **Never commit this file.** It is already in `.gitignore`. It contains real credentials for the live database, Firebase, and all other services.

---

## Step 4 — Set Up Google Cloud Storage (GCS) Access

GCS is used for storing uploaded files (payment proofs, lease PDFs, maintenance photos). This is the only step that requires coordination with Rensho before you can proceed.

#### What Rensho does first (one-time per teammate)

1. Go to **GCP Console → IAM & Admin → IAM**
2. Click **"Grant access"**
3. Enter your **Google account email** (Gmail or any Google account)
4. Set the role to **`Storage Object Admin`**
5. Click **Save**

> **Tell Rensho your Google account email first.** He must complete this step before your credentials will work.

#### What you do (one-time setup)

**Step 1** — Install the Google Cloud SDK:

- **Mac (Homebrew):**
  ```bash
  brew install --cask google-cloud-sdk
  ```
- **Windows / other:** Download the installer from [cloud.google.com/sdk/docs/install](https://cloud.google.com/sdk/docs/install)

Restart your terminal after installing.

**Step 2** — Log in with your Google account:
```bash
gcloud auth application-default login
```

A browser window opens. Sign in with the **same Google account email you gave Rensho**. You'll see a success message in the terminal when done.

**Step 3** — Set the GCP project:
```bash
gcloud config set project project-7abacd55-e70a-4f23-bd3
```

You do not need to change anything in `.env` — GCS will pick up your credentials automatically.

---

## Step 5 — Install Dependencies

```bash
npm install
```

This installs Express, MySQL2 (TiDB), Firebase Admin, GCS client, bcrypt, JWT, multer, and everything else. Takes about 30 seconds on first run.

---

## Step 6 — Run the Server

```bash
npm run dev
```

You should see output like:

```
PropRMS server running on http://localhost:3000
TiDB Cloud connected
Firebase Admin ready
```

If you see all three lines, everything is working. Open your browser and go to:

```
http://localhost:3000/login.html
```

---

## Test Accounts

Ask Rensho for the **email and password** for each role.

| Role | Access |
|------|--------|
| **Property Manager** | Full operational access — dashboard, applications, leases, payments, maintenance, analytics |
| **System Admin** | Same as manager + user management and audit logs. Login sends a 6-digit OTP to that email — you need access to the inbox. |
| **Tenant** | Register yourself (instructions below) |

### Registering your own tenant account

1. Go to `http://localhost:3000/register.html`
2. Fill in the form and submit
3. Your account starts as **unverified** — you cannot log in yet
4. Ask whoever has the manager or admin account to verify you:
   - **Manager:** `manager/tenants.html` → Pending Verification tab → Verify
   - **Admin:** `manager/user-management.html` → find your account → shield icon → Verify

---

## What Each Role Can Do

### Guest (no login required)
- `http://localhost:3000` — browse available units publicly

### Tenant (login required, must be verified first)
- **Dashboard** — `tenant/dashboard.html` — your unit info, next payment due, open tickets
- **Browse units** — `tenant/browse.html` — reserve available units
- **My lease** — `tenant/lease.html` — view lease details and download signed PDF
- **Payments** — `tenant/payments.html` — view invoices, upload payment proof
- **Maintenance** — `tenant/maintenance.html` — file and track maintenance requests
- **Edit profile / change photo / change password** — click your name in the top-right navbar

### Property Manager
- **Dashboard** — `manager/dashboard.html` — occupancy, rent collected, overdue invoices, score overview
- **Properties & Units** — `manager/properties.html` — add/edit/delete properties and units
- **Tenants** — `manager/tenants.html` — active tenants with score badges, pending verification tab
- **Applications** — `manager/applications.html` — review, approve/reject, view uploaded documents
- **Leases** — `manager/leases.html` — create leases, track expiry, upload/generate PDFs
- **Payments** — `manager/payments.html` — verify/reject proofs, record cash payments, send reminders
- **Maintenance** — `manager/maintenance.html` — assign staff and resolve tickets
- **Tenant Analytics Profile** — `manager/tenant-analytics.html?id=<user_id>` — individual DSS score
- **Analytics Dashboard** — `manager/analytics-dashboard.html` — portfolio-wide charts and score grid

### System Admin (everything Manager has, plus)
- **User Management** — `manager/user-management.html` — edit any user, verify/unverify tenants, deactivate accounts
- **Audit Logs** — `manager/audit-logs.html` — full trail of all system events
- Login requires an **Email OTP** — a 6-digit code is sent to the admin email after password entry

---

## Triggering Automated Jobs Manually

Two jobs normally run on a schedule (Cloud Scheduler) in production. For local testing, trigger them manually with Postman, Insomnia, or curl. You need a Manager or Admin JWT token.

**How to get a token:** Log in via `POST http://localhost:3000/api/v1/auth/login` with manager credentials and copy the `token` from the response. Paste it as a Bearer token header for the requests below.

| Job | Request |
|-----|---------|
| Generate invoices for this month | `POST http://localhost:3000/api/v1/payments/invoices/generate` |
| Mark overdue invoices | `POST http://localhost:3000/api/v1/payments/invoices/mark-overdue` |
| Send 60-day lease expiry warnings | `POST http://localhost:3000/api/v1/leases/check-expiry` |

All three require: `Authorization: Bearer <token>`

---

## Troubleshooting

**`Error: Cannot find module '...'` on `npm run dev`**
→ Run `npm install` first.

**`TiDB connection failed` / `ECONNREFUSED` / `Access denied`**
→ Your `.env` is missing or in the wrong folder. It must be in the project root alongside `package.json`.

**`Error: Could not load the default credentials`**
→ GCS cannot find your Google credentials. Make sure you ran `gcloud auth application-default login` with the same Google account Rensho added to IAM. Also confirm the project is set: `gcloud config set project project-7abacd55-e70a-4f23-bd3`

**Avatar upload or file upload returns 500**
→ Same as above — GCS credentials are not configured correctly.

**OTP not arriving (admin login or forgot password)**
→ Check your spam folder. The email comes from a MailerSend test domain. In dev mode, the OTP is also printed directly in the terminal running `npm run dev` — check there.

**Page is blank or stuck on loading**
→ Open browser DevTools (F12) → Console and Network tabs:
- `401` — not logged in or token expired, go back to login
- `403` — your role doesn't have access to that page
- `500` — server error, check the terminal for the error message

**Port 3000 already in use**
→ Kill the existing process: `kill $(lsof -ti:3000)` — or add `PORT=3001` to your `.env` and open `http://localhost:3001` instead.

---

## Ground Rules

1. **Always pull before you start** — `git pull origin rence` before touching any file
2. **Never commit `.env` or `service-account.json`** — already in `.gitignore`, but double-check before every push
3. **Never push directly to `main`** — all work goes to `rence` or a personal feature branch
4. **Scores are never set manually** — the analytics engine computes them from verified payments only
5. **Tenants cannot see their own score** — strict RBAC rule, do not expose it anywhere in the tenant UI
6. **All IDs are UUID v4** — never use auto-increment integers for primary keys
7. **Parameterized queries only** — no raw SQL string concatenation, ever

---

## What is CLAUDE.md?

`CLAUDE.md` in the project root is a special file that **Claude Code reads automatically** when you open the project. It contains the full thesis context — all 13 database tables, the DSS formula, RBAC rules, business logic, coding conventions, and the 9-phase build order — so Claude already understands the system without you having to explain it every session.

If Claude gives you a wrong answer about the system, check if `CLAUDE.md` has the correct rule. If it does, re-state it in your message to Claude.
