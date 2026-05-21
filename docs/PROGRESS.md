# Implementation Progress — PropRMS

**Cloud-Based Property Rental Management System with Tenant Analytics**
Last updated: May 2026

This file tracks what has been completed and what still needs to be built.
Update this file whenever a phase or feature is finished.

---

## ✅ Completed

### Project Setup
- [x] Folder renamed to `property-rental-management-system`
- [x] React/Vite scaffold removed — correct tech stack (HTML5 + Bootstrap 5 + Node.js) in place
- [x] `package.json` updated with correct project name and scripts
- [x] `.gitignore` updated for Node.js project
- [x] `.env.example` created with all required variable names and documentation

### CLAUDE.md (AI Context File)
- [x] Full thesis content documented (schema, DSS, RBAC, business rules, RA 10173)
- [x] Folder structure documented
- [x] Environment variables reference table
- [x] 9-phase backend build order with rationale

### Frontend — All 16 Screens Scaffolded (Placeholders Only)

> ⚠️ **Important:** Having all 16 screen files created does NOT mean the frontend is done.
> These are structural placeholders — the correct layout, navigation, modals, tables, and forms
> are in place based on the proposed design, but every screen still requires:
>
> - **UI refinement** — visual polish, spacing, responsiveness testing across screen sizes
> - **Real data binding** — all pages currently call `/api/v1/...` endpoints that do not exist yet, so nothing displays
> - **Form validation** — client-side validation logic needs to be completed per screen
> - **Error and empty states** — proper handling when data is missing or requests fail
> - **UAT feedback integration** — screens will likely need adjustments after client review with Sir Alvin
>
> Think of these files as a **starting skeleton** that matches the proposed design — not a finished frontend.

| Screen | File | Scaffold Status |
|--------|------|----------------|
| Public Unit Browse | `frontend/index.html` | Placeholder ⚠️ |
| Login | `frontend/login.html` | Placeholder ⚠️ |
| Tenant Registration | `frontend/register.html` | Placeholder ⚠️ |
| Manager Dashboard | `frontend/manager/dashboard.html` | Placeholder ⚠️ |
| Properties & Units | `frontend/manager/properties.html` | Placeholder ⚠️ |
| Tenant Management | `frontend/manager/tenants.html` | Placeholder ⚠️ |
| Application Review | `frontend/manager/applications.html` | Placeholder ⚠️ |
| Tenant Analytics Profile | `frontend/manager/tenant-analytics.html` | Placeholder ⚠️ |
| Analytics Dashboard | `frontend/manager/analytics-dashboard.html` | Placeholder ⚠️ |
| Lease Management | `frontend/manager/leases.html` | Placeholder ⚠️ |
| Payment Tracking | `frontend/manager/payments.html` | Placeholder ⚠️ |
| Maintenance Requests | `frontend/manager/maintenance.html` | Placeholder ⚠️ |
| Tenant Dashboard | `frontend/tenant/dashboard.html` | Placeholder ⚠️ |
| Browse Units (auth) | `frontend/tenant/browse.html` | Placeholder ⚠️ |
| My Lease | `frontend/tenant/lease.html` | Placeholder ⚠️ |
| Tenant Payments | `frontend/tenant/payments.html` | Placeholder ⚠️ |
| Tenant Maintenance | `frontend/tenant/maintenance.html` | Placeholder ⚠️ |

### Shared Frontend Utilities

| File | What it does |
|------|-------------|
| `frontend/assets/js/auth.js` | JWT token storage, `requireRole()`, `logout()`, `redirectAfterLogin()` |
| `frontend/assets/js/api.js` | `fetch` wrapper — auto-injects Bearer token, handles 401 redirect |
| `frontend/assets/js/layout.js` | Injects manager sidebar and tenant navbar dynamically on every page |
| `frontend/assets/css/main.css` | Sidebar, auth cards, score badge colors, status text colors |
| `frontend/assets/css/dashboard.css` | Stat cards, chart containers, score gauge, formula box |

---

## ❌ Not Yet Done

### Backend — 0% Implemented

`npm install` has not been run. No dependencies are installed.
No routes, controllers, or models exist. Follow the phase order — each phase depends on the previous one.

| Phase | Module | What to Build |
|-------|--------|--------------|
| **1** | Auth | `POST /auth/register`, `POST /auth/login`, JWT middleware, RBAC middleware |
| **2** | Properties & Units | Full CRUD, public `GET /units?status=available` (no auth required) |
| **3** | Applications | Reserve unit, GCS document upload, approve/reject flow, 7-day expiry |
| **4** | Leases | Documenso API integration, webhook handler, offline lease upload to GCS |
| **5** | Payments | Auto-invoice generation, proof upload to GCS, verify/reject, grace period, late fees, overdue alert |
| **6** | Analytics Engine | DSS composite score formula in `utils/analyticsEngine.js`, auto-trigger on payment verify |
| **7** | Maintenance | File/assign/resolve tickets, GCS photo upload |
| **8** | Notifications | Firebase Realtime in-app, MailerSend email, Pub/Sub dispatcher |
| **9** | Dashboard | All aggregation endpoints for manager dashboard charts and stats |

### Infrastructure — Not Yet Set Up

- [ ] PlanetScale database created + all 13 tables migrated
- [ ] Firebase project created — Authentication + Realtime Database enabled
- [ ] GCS bucket created with AES-256 encryption and Uniform access control
- [ ] GCP service account credentials downloaded (never commit the JSON file)
- [ ] `.env` file created and filled with real credentials
- [ ] `npm install` run with all backend dependencies
- [ ] Cloud Run deployment configured
- [ ] Cloud Scheduler jobs for monthly invoice generation + 60-day lease expiry warnings
- [ ] Documenso account created + API key obtained
- [ ] MailerSend account created + verified sender domain configured
- [ ] Cloud Pub/Sub topic `prms-notifications` created

---

## Progress Report Files

GitHub commit history alone can be hard to follow — commits can be vague, out of order, or missing context on *why* something was done. To keep everyone on the same page, each member is encouraged to drop a short progress report file inside this `docs/` folder whenever a meaningful chunk of work is completed.

This is not mandatory for every small commit — only when something notable is finished, blocked, or changed in direction.

### Suggested Naming Convention

Here are a few options — pick one and stick to it as a team:

**Option A — Phase + sequential number (recommended)**
Best when progress maps closely to the 9 backend phases.
```
docs/
├── REPORT-P1-01-auth-setup.md
├── REPORT-P1-02-rbac-middleware.md
├── REPORT-P2-01-properties-crud.md
├── REPORT-P3-01-applications-gcs-upload.md
```

**Option B — Date + brief description**
Best for logging weekly or session-based progress regardless of phase.
```
docs/
├── REPORT-2026-05-15-project-setup.md
├── REPORT-2026-05-20-auth-backend.md
├── REPORT-2026-05-27-units-crud-complete.md
```

**Option C — Sequential number + title only**
Simplest format, good if the team prefers less structure.
```
docs/
├── REPORT-001-project-setup.md
├── REPORT-002-auth-backend.md
├── REPORT-003-properties-units.md
```

### What to Include in Each Report

Keep it short — a few bullet points is enough:

```
# Report: [Title]
Date: YYYY-MM-DD
Author: [Name]

## What was done
- ...

## What's next
- ...

## Blockers / Notes
- ...
```

> These files get committed to the repo just like any other file, so the whole team sees them on GitHub without digging through commit messages.
