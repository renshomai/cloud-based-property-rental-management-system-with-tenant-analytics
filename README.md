# Cloud-Based Property Rental Management System with Tenant Analytics

**Course:** ITS200-1 — Thesis 3 | Mapúa University – Makati
**Team:** Del Rosario · Sampoleo · Mirchandani
**UAT Client:** Sir Alvin Del Mundo (Property Manager, Metro Manila)

---

## Why We Are Building This

Property managers in Metro Manila — particularly small-to-mid-scale operators — still rely on manual, fragmented processes: spreadsheets for rent tracking, physical folders for lease documents, group chats for maintenance reports, and gut feel for tenant renewal decisions.

This system was designed specifically around the real operational pain points surfaced during our client interviews with Sir Alvin Del Mundo. The core problems we are solving:

- **No structured payment tracking** — overdue rents are discovered late, reminders are manual
- **No objective basis for renewal decisions** — managers decide based on memory, not data
- **Lease documents are paper-based** — no digital signing, no central storage, easy to lose
- **Maintenance requests are informal** — filed through messages, resolution time is not tracked
- **No tenant analytics** — there is no way to quantify how "good" a tenant is over time

Our solution is a **full production web application** (not a prototype) that consolidates all of these into one cloud-based system, with a built-in **Decision Support System (DSS)** that computes a composite tenant score to assist — not replace — the manager's renewal judgment.

The system is scoped to a **single operator** (one property manager, multiple properties across Metro Manila). This is intentional — not a limitation.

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
| Backend | Node.js + Express.js (REST API) |
| Primary Database | TiDB Cloud Serverless (MySQL-compatible) |
| Realtime / Auth | Firebase Realtime Database + Firebase Authentication |
| File Storage | Google Cloud Storage (AES-256 at rest) |
| E-Signature | Documenso (REST/OAuth2) |
| Email Notifications | MailerSend |
| Cloud Infra | GCP — Cloud Run, Pub/Sub, Scheduler, IAP, Armor, KMS, Secret Manager |
| Security | TLS 1.3 in transit · AES-256 at rest · JWT · 2FA (Admin only) |

---

## Project Structure

```
property-rental-management-system/
├── CLAUDE.md              ← AI context file — read before contributing
├── README.md              ← You are here
├── .env.example           ← Environment variable template (never commit .env)
├── package.json
│
├── backend/               ← Node.js + Express
│   ├── server.js
│   ├── config/            ← db.js · firebase.js · gcs.js
│   ├── controllers/
│   ├── routes/
│   ├── middleware/        ← auth · rbac
│   ├── models/
│   └── utils/
│
└── frontend/              ← All HTML screens (Bootstrap 5, vanilla JS)
    ├── index.html         ← Public unit browsing (Guest)
    ├── login.html
    ├── register.html
    ├── manager/           ← 9 screens (Dashboard through Maintenance)
    ├── tenant/            ← 5 screens (Dashboard through Maintenance)
    └── assets/
        ├── css/           ← main.css · dashboard.css
        └── js/            ← auth.js · api.js · layout.js
```

---

## Local Development Setup

### Prerequisites
- Node.js 18+
- A `.env` file — copy `.env.example` and fill in credentials (see `docs/TEAMMATE-GUIDE.md`)

### Frontend Only (Available Now)

No backend or credentials needed. Runs a static file server over the `frontend/` directory.

```bash
npm run dev:frontend
```

Then open: [http://localhost:3000/login.html](http://localhost:3000/login.html)

> Pages will load and display correctly but show no data — API endpoints are not yet implemented.

### Full Stack (Once Backend is Implemented)

```bash
# Install dependencies
npm install

# Start the Express server (serves frontend + API)
npm run dev
```

Then open: [http://localhost:3000](http://localhost:3000)

---

## Documentation

| Document | Purpose |
|----------|---------|
| [`CLAUDE.md`](CLAUDE.md) | Full thesis context for Claude Code AI — database schema, DSS formula, RBAC rules, build order |
| [`docs/TEAMMATE-GUIDE.md`](docs/TEAMMATE-GUIDE.md) | Implementation progress tracker + how to use Claude Code on this project |
| [`docs/GITHUB-SETUP.md`](docs/GITHUB-SETUP.md) | Step-by-step guide for creating the GitHub repository and connecting via CLI or GitHub Desktop |
| [`.env.example`](.env.example) | All required environment variable names with descriptions |

---

## Team

| Name | Role |
|------|------|
| Del Rosario | Team Lead / Developer |
| Sampoleo | Developer |
| Mirchandani | Developer |

**Thesis Adviser / UAT Client:** Sir Alvin Del Mundo
**Course:** ITS200-1 — Thesis 3, Mapúa University – Makati, AY 2025–2026
