# Cloud-Based Property Rental Management System with Tenant Analytics

**Course:** ITS200-1 — Thesis 3 | Mapúa University – Makati
**Team:** Del Rosario · Sampoleo · Mirchandani
**Thesis Adviser:** Sir Elcid Serrano
**UAT Client:** Sir Alvin Del Mundo (Property Manager, Metro Manila)

> **Status:** All 9 phases complete + all 15 post-defense panel revisions implemented (REV-10 through REV-24). System cleared for final submission.

---

## Why We Are Building This

Property managers in Metro Manila — particularly small-to-mid-scale operators — still rely on manual, fragmented processes: spreadsheets for rent tracking, physical folders for lease documents, group chats for maintenance reports, and gut feel for tenant renewal decisions.

This system was designed specifically around the real operational pain points surfaced during client interviews with Sir Alvin Del Mundo:

- **No structured payment tracking** — overdue rents are discovered late, reminders are manual
- **No objective basis for renewal decisions** — managers decide based on memory, not data
- **Lease documents are paper-based** — no digital signing, no central storage, easy to lose
- **Maintenance requests are informal** — filed through messages, resolution time is not tracked
- **No tenant analytics** — no way to quantify how "good" a tenant is over time

Our solution is a **full production web application** (not a prototype) that consolidates all of these into one cloud-based system, with a built-in **Decision Support System (DSS)** that computes a composite tenant score to assist — not replace — the manager's renewal judgment.

Scoped to a **single operator** (one property manager, multiple properties across Metro Manila). This is intentional, not a limitation.

---

## System Overview

| Item | Detail |
|------|--------|
| Type | Full production web application |
| Users | Guest · Tenant · Property Manager · System Administrator |
| Scope | Single-operator, multi-property, Metro Manila |
| DSS | Rule-based composite score formula (not AI/ML) |
| Compliance | RA 10173 — Data Privacy Act of 2012 |

### Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | HTML5, CSS3, Bootstrap 5, JavaScript (vanilla) |
| Charts | Chart.js |
| Backend | Node.js + Express.js (REST API, `/api/v1/` prefix) |
| Primary Database | TiDB Cloud Serverless (MySQL-compatible, SSL) |
| Realtime / Auth | Firebase Realtime Database + Firebase Authentication |
| File Storage | Google Cloud Storage (AES-256 at rest) |
| E-Signature | Documenso (REST API) |
| Email | MailerSend (10 HTML templates) |
| Cloud Infra | GCP — Cloud Run, Cloud Scheduler, IAP, Armor, KMS, Secret Manager |
| Security | TLS 1.3 in transit · AES-256 at rest · JWT · Email OTP 2FA (Admin only) |

---

## Project Structure

```
property-rental-management-system/
├── CLAUDE.md              ← AI context file — full schema, DSS formula, RBAC rules
├── README.md              ← You are here
├── Dockerfile             ← Docker image for the Express backend
├── compose.yaml           ← Docker Compose for local containerised dev
├── .dockerignore
├── .env                   ← Never commit — copy from .env.example
├── .env.example           ← All required variable names with descriptions
├── package.json
│
├── migrations/        ← Sequential SQL migration files (run manually by repo owner in TiDB Cloud)
│   ├── 001_add_unit_photos_table.sql
│   ├── 002_add_inquiries_table.sql
│   ├── 003_add_lease_upload_notes.sql
│   ├── 004_add_down_payment.sql
│   ├── 005_add_transaction_number.sql
│   ├── 006_add_scheduled_maintenance_status.sql
│   ├── 007_add_utility_amount.sql
│   └── 008_add_resolution_photo.sql
│
├── backend/
│   ├── server.js          ← Express entry point; serves /frontend as static
│   ├── config/
│   │   ├── db.js          ← TiDB Cloud MySQL connection pool
│   │   ├── firebase.js    ← Firebase Admin SDK
│   │   └── gcs.js         ← Google Cloud Storage client
│   ├── controllers/       ← One file per domain (camelCase.controller.js)
│   ├── routes/            ← One file per domain (camelCase.routes.js)
│   ├── middleware/
│   │   ├── auth.middleware.js   ← JWT verification
│   │   └── rbac.middleware.js   ← allowRoles() factory
│   ├── models/            ← Query helpers (PascalCase.model.js)
│   └── utils/
│       ├── analyticsEngine.js  ← DSS composite score computation
│       ├── mailer.js           ← MailerSend email dispatch
│       ├── notifier.js         ← In-app + Firebase notification writer
│       ├── documenso.js        ← Documenso e-signature API wrapper
│       └── leasePdf.js         ← PDF generation helper
│
├── frontend/              ← Static HTML served by Express
│   ├── index.html         ← Guest landing page (CTA → browse units)
│   ├── properties-guest.html  ← Guest unit browse (no login required)
│   ├── login.html         ← All roles (admin OTP step + forgot password)
│   ├── register.html      ← Tenant self-registration + RA 10173 consent
│   │
│   ├── manager/           ← 11 screens (Property Manager + System Admin)
│   │   ├── dashboard.html
│   │   ├── properties.html
│   │   ├── tenants.html
│   │   ├── applications.html
│   │   ├── tenant-analytics.html
│   │   ├── analytics-dashboard.html
│   │   ├── leases.html
│   │   ├── payments.html
│   │   ├── maintenance.html
│   │   ├── user-management.html   ← System Admin only
│   │   └── audit-logs.html        ← System Admin only
│   │
│   ├── tenant/            ← 5 screens (Tenant Portal)
│   │   ├── dashboard.html
│   │   ├── browse.html
│   │   ├── lease.html
│   │   ├── payments.html
│   │   └── maintenance.html
│   │
│   └── assets/
│       ├── css/
│       │   ├── main.css       ← Shared styles (sidebar, topbar, score badges)
│       │   └── dashboard.css  ← Stat cards, chart containers, score gauge
│       ├── js/
│       │   ├── auth.js        ← JWT storage, requireRole(), logout()
│       │   ├── api.js         ← Fetch wrapper → /api/v1/
│       │   └── layout.js      ← Sidebar + topbar injection, profile/crop modal
│       └── img/
│
└── docs/
    ├── PROGRESS.md            ← Phase-by-phase implementation log + scope checklist
    ├── progress-report.html   ← Formatted HTML version of the progress report
    ├── TEAMMATE-GUIDE.md      ← Setup guide and AI-assisted dev ground rules
    ├── TEAMMATE-GUIDE.html    ← Formatted HTML version
    └── CHANGELOG.md           ← Version history
```

---

## Local Development Setup

### Prerequisites

- **Node.js 18+**
- **A filled `.env` file** — copy `.env.example`, then fill in all credentials
- **GCS authentication** — run `gcloud auth application-default login` (see GCS note below)

### 1. Clone and Install

```bash
git clone <repo-url>
cd property-rental-management-system
npm install
```

### 2. Configure Environment

```bash
cp .env.example .env
# Open .env and fill in all values
```

Required credentials:
- **TiDB Cloud** — connection string from TiDB Cloud dashboard → Connect → Node.js
- **Firebase** — project ID, client email, private key, and database URL from service account JSON
- **Google Cloud Storage** — bucket name, project ID, and ADC (see below)
- **JWT** — generate a strong secret: `openssl rand -base64 64`
- **Documenso** — API key from Documenso dashboard → Settings → API
- **MailerSend** — API key from MailerSend → Email → API Tokens

### 3. GCS Authentication (Important)

Do **not** try to create a service account JSON key — org policy blocks this. Instead, authenticate with your own Google account:

```bash
gcloud auth application-default login
gcloud auth application-default set-quota-project <YOUR_GCP_PROJECT_ID>
```

Your account must have **Storage Admin** + **Service Usage Consumer** roles on the project. Ask the team lead to grant these via GCP IAM.

### 4. Start the Server

```bash
npm run dev
```

Open: [http://localhost:3000](http://localhost:3000)

The Express server serves both the API (`/api/v1/`) and the frontend (static files).

### Alternative — Docker

```bash
docker compose up
```

This builds the image and runs the server on port 3000. Requires the `.env` file to be present.

### Frontend Only (No Backend Needed)

If you only need to work on HTML/CSS/JS without a backend connection:

```bash
npm run dev:frontend
```

Open: [http://localhost:3000/login.html](http://localhost:3000/login.html)

Pages render correctly but API calls will fail — suitable for layout and styling work only.

---

## Test Accounts (Local / UAT)

Create accounts via `POST /api/v1/auth/register`, then verify them through the admin panel or via direct DB update (`UPDATE USERS SET is_verified = 1 WHERE email = '...'`).

| Role | How to Create |
|------|--------------|
| Tenant | Self-register at `/register.html` → manager verifies |
| Property Manager | Insert directly into USERS table with `role = 'property_manager'` |
| System Admin | Insert directly into USERS table with `role = 'system_admin'` |

> System Admin login triggers an Email OTP step — ensure MailerSend is configured and the admin email is reachable.

---

## Manual Scheduler Triggers (UAT)

Cloud Scheduler is deferred to the deployment phase. During local UAT, trigger these endpoints manually via Postman with a manager or admin JWT:

| Endpoint | What It Does |
|----------|-------------|
| `POST /api/v1/payments/invoices/generate` | Generates monthly invoices for all active leases |
| `POST /api/v1/payments/invoices/mark-overdue` | Marks past-due invoices as overdue, sends alerts |
| `POST /api/v1/leases/check-expiry` | Sends 60-day expiry notifications (deduped per 7 days) |
| `POST /api/v1/analytics/recalculate-all` | Backfills DSS scores for all tenants |

---

## Documentation

| Document | Purpose |
|----------|---------|
| [`CLAUDE.md`](CLAUDE.md) | Full thesis context for Claude Code — schema, DSS formula, RBAC rules, build order |
| [`docs/PROGRESS.md`](docs/PROGRESS.md) | Phase-by-phase implementation log + full scope verification checklist |
| [`docs/progress-report.html`](docs/progress-report.html) | Formatted HTML progress report (open in browser) |
| [`docs/revisions-report.html`](docs/revisions-report.html) | Full system revisions report — all 18 items, 8 migrations (open in browser → print to PDF) |
| [`docs/TEAMMATE-GUIDE.md`](docs/TEAMMATE-GUIDE.md) | How to set up the project + ground rules for AI-assisted development |
| [`docs/CHANGELOG.md`](docs/CHANGELOG.md) | Version history and release notes |
| [`.env.example`](.env.example) | All required environment variable names with descriptions |

---

## Team

| Name | Role |
|------|------|
| Del Rosario | Team Lead / Developer |
| Sampoleo | Developer |
| Mirchandani | Developer |

**Thesis Adviser:** Sir Elcid Serrano
**UAT Client:** Sir Alvin Del Mundo (Property Manager, Metro Manila)
**Course:** ITS200-1 — Thesis 3, Mapúa University – Makati, AY 2025–2026
