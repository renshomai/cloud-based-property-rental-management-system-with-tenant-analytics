# Teammate Guide — PropRMS

**Cloud-Based Property Rental Management System with Tenant Analytics**
ITS200-1 — Thesis 3 | Mapúa University – Makati
Team: Del Rosario · Sampoleo · Mirchandani

---

## What is CLAUDE.md?

`CLAUDE.md` is a special file that **Claude Code reads automatically** every time you open this project in your IDE or terminal. It contains the complete context of our thesis proposal — the database schema, DSS formula, RBAC rules, business logic, coding conventions, and the backend build order — so Claude already understands the system without you having to explain it every session.

**Think of it as briefing Claude on your thesis before every coding session.**

It covers:
- Full tech stack decisions and why
- All 13 database tables with column types, PKs, and FKs
- The DSS composite score formula with sample computation
- RBAC rules per role (Guest, Tenant, Manager, Admin)
- All key business rules (unit flow, lease rules, payment escalation, score recalculation)
- RA 10173 Data Privacy Act compliance requirements
- Project folder structure
- Environment variables reference table
- 9-phase backend build order with rationale

> If Claude gives you a wrong answer about the system (wrong schema, wrong formula, wrong role access), check whether CLAUDE.md has the correct information. If it does, Claude may have drifted — re-state the rule. If CLAUDE.md is missing something, add it and tell the team.

---

## How to Use Claude Code on This Project

### Option A — VS Code Extension

1. Install the **Claude Code** extension from the VS Code Marketplace
2. Open the `property-rental-management-system` folder in VS Code
3. Claude Code loads `CLAUDE.md` automatically
4. Open the Claude panel and start working — it already knows the schema, DSS, roles, and build order

### Option B — Terminal (CLI)

```bash
# Install Claude Code globally (requires Node.js 18+)
npm install -g @anthropic-ai/claude-code

# Navigate to the project
cd property-rental-management-system

# Start Claude Code
claude
```

### Useful Starter Prompts

```
"What backend phase should we implement next based on the build order?"

"Implement Phase 1 auth — register and login endpoints with JWT and Firebase Auth."

"Wire up the TiDB Cloud connection in backend/config/db.js using DATABASE_URL from .env."

"Build the RBAC middleware in backend/middleware/rbac.middleware.js following the roles in CLAUDE.md."

"Add the analytics engine to backend/utils/analyticsEngine.js using the DSS formula in CLAUDE.md."
```

---

## Ground Rules for AI-Assisted Development

1. **Always pull before you start** — `git pull origin dev` before opening any file.
2. **Work on your own feature branch** — never commit directly to `main`. Branch off `dev`.
3. **Follow the phase build order in CLAUDE.md** — phases depend on each other. Do not skip ahead.
4. **Never commit `.env`** — it contains real credentials. Only `.env.example` is safe to commit.
5. **Never commit service account JSON files** — GCP credentials. They are already in `.gitignore`.
6. **Scores are never set manually** — the analytics engine computes them. Reject any code that sets `composite_score` directly.
7. **Tenants cannot see their own score** — strict RBAC rule. Do not expose the score field to the tenant role anywhere.
8. **Verified records are locked** — signed leases and confirmed payments cannot be modified. Enforce this in the backend.
9. **All IDs are UUID v4** — never use auto-increment integers for primary keys.
10. **Parameterized queries only** — no raw SQL string concatenation. Ever.

---

## Implementation Progress

### ✅ Completed

#### Project Setup
- [x] Folder renamed to `property-rental-management-system`
- [x] React/Vite scaffold removed — correct tech stack (HTML5 + Bootstrap 5 + Node.js) in place
- [x] `package.json` updated with correct project name and scripts
- [x] `.gitignore` updated for Node.js project
- [x] `.env.example` created with all required variable names

#### CLAUDE.md
- [x] Full thesis content documented (schema, DSS, RBAC, business rules, RA 10173)
- [x] Folder structure documented
- [x] Environment variables reference table
- [x] 9-phase backend build order with rationale

#### Frontend — All 16 Screens Scaffolded

All pages are Bootstrap 5 HTML with correct navigation, modals, tables, and forms.
They call `/api/v1/...` endpoints but show no data yet — the backend does not exist.

| Screen | File | Notes |
|--------|------|-------|
| Public Unit Browse | `frontend/index.html` | Guest view, no login required |
| Login | `frontend/login.html` | All roles, redirects by role on success |
| Tenant Registration | `frontend/register.html` | Includes RA 10173 consent checkbox |
| Manager Dashboard | `frontend/manager/dashboard.html` | 6 stat cards + 2 Chart.js charts |
| Properties & Units | `frontend/manager/properties.html` | Per-property unit table, add modals |
| Tenant Management | `frontend/manager/tenants.html` | Score badges, filter by classification |
| Application Review | `frontend/manager/applications.html` | Tab nav by status, approve/reject modal |
| Tenant Analytics Profile | `frontend/manager/tenant-analytics.html` | Score gauge, breakdown, trigger log |
| Analytics Dashboard | `frontend/manager/analytics-dashboard.html` | Portfolio charts, score grid |
| Lease Management | `frontend/manager/leases.html` | 60-day warning rows, score-colored renew button |
| Payment Tracking | `frontend/manager/payments.html` | Monthly summary cards, verify modal |
| Maintenance Requests | `frontend/manager/maintenance.html` | Urgency filter, assign/update modal |
| Tenant Dashboard | `frontend/tenant/dashboard.html` | Unit card, next payment, activity feed |
| Browse Units (auth) | `frontend/tenant/browse.html` | Reserve button active for logged-in tenants |
| My Lease | `frontend/tenant/lease.html` | Signature status, Documenso CTA, PDF download |
| Tenant Payments | `frontend/tenant/payments.html` | Upload proof, payment history |
| Tenant Maintenance | `frontend/tenant/maintenance.html` | Submit ticket with photo, view status |

#### Shared Frontend Utilities

| File | What it does |
|------|-------------|
| `frontend/assets/js/auth.js` | JWT token storage, `requireRole()`, `logout()`, `redirectAfterLogin()` |
| `frontend/assets/js/api.js` | `fetch` wrapper — auto-injects Bearer token, handles 401 redirect |
| `frontend/assets/js/layout.js` | Injects manager sidebar and tenant navbar dynamically on every page |
| `frontend/assets/css/main.css` | Sidebar, auth cards, score badge colors, status text colors |
| `frontend/assets/css/dashboard.css` | Stat cards, chart containers, score gauge, formula box |

---

### ❌ Not Yet Done

#### Backend — 0% Implemented

`npm install` has not been run. No dependencies are installed. No routes, controllers, or models exist.
Follow the phase order — each phase unlocks the next.

| Phase | Module | What to Build |
|-------|--------|--------------|
| **1** | Auth | `POST /auth/register`, `POST /auth/login`, JWT middleware, RBAC middleware |
| **2** | Properties & Units | Full CRUD, public `GET /units?status=available` (no auth) |
| **3** | Applications | Reserve unit, GCS document upload, approve/reject, 7-day expiry |
| **4** | Leases | Documenso API integration, webhook handler, offline lease upload |
| **5** | Payments | Auto-invoice, proof upload to GCS, verify/reject, grace period, late fees, overdue alert |
| **6** | Analytics Engine | DSS formula in `utils/analyticsEngine.js`, auto-trigger on payment verify |
| **7** | Maintenance | File/assign/resolve, GCS photo upload |
| **8** | Notifications | Firebase Realtime writes, MailerSend emails, Pub/Sub dispatcher |
| **9** | Dashboard | Aggregation endpoints for manager dashboard charts |

#### Infrastructure — Not Yet Set Up

- [ ] TiDB Cloud Serverless cluster created + tables migrated (all 13 tables from CLAUDE.md schema)
- [ ] Firebase project created — Auth + Realtime Database enabled
- [ ] GCS bucket created with AES-256 encryption and Uniform access control
- [ ] GCP service account credentials downloaded (never commit the JSON)
- [ ] `.env` file created and filled with real credentials
- [ ] Cloud Run deployment configured
- [ ] Cloud Scheduler jobs for monthly invoices + 60-day lease expiry warnings
- [ ] Documenso account + API key obtained
- [ ] MailerSend account + verified sender domain set up
- [ ] Cloud Pub/Sub topic `prms-notifications` created
