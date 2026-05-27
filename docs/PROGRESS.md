# Implementation Progress — PropRMS

**Cloud-Based Property Rental Management System with Tenant Analytics**
Last updated: May 27, 2026

---

## Overall Status: Complete — System Ready for UAT

All 9 development phases (backend + frontend) are fully implemented and wired end-to-end. The full lifecycle works: guest browse → tenant registration → application → lease signing → invoice generation → payment verification → DSS score computation → analytics dashboard → maintenance tracking → real-time notifications → manager dashboard summary.

---

## ✅ Phase 1 — Auth Foundation

- `POST /api/v1/auth/register` — bcrypt hash, creates USERS row (tenant role, pending verification)
- `POST /api/v1/auth/login` — validates credentials, issues JWT; blocks unverified tenants with clear message; triggers Email OTP 2FA for system_admin role
- `POST /api/v1/auth/verify-otp` — validates admin OTP from Firebase RTDB, issues JWT on success
- `PATCH /api/v1/auth/profile` — tenant/manager updates own email, mobile, password
- `POST /api/v1/auth/forgot-password` — sends 6-digit OTP to email via MailerSend, stores in Firebase RTDB
- `POST /api/v1/auth/reset-password` — verifies OTP, resets password, single-use consumption
- `POST /api/v1/auth/avatar` — uploads cropped image to GCS, stores path in USERS
- `GET /api/v1/auth/avatar/:userId` — unauthenticated GCS proxy stream (no signed URL needed)
- JWT middleware (`auth.middleware.js`) — verifies Bearer token on all protected routes
- RBAC middleware (`rbac.middleware.js`) — `allowRoles(...roles)` factory applied per route
- `frontend/login.html` — login form, admin OTP step with countdown timer, forgot password step with OTP timer
- `frontend/register.html` — registration form with RA 10173 consent checkbox

---

## ✅ Phase 2 — Properties & Units

- Full CRUD for PROPERTIES and UNITS (manager/admin only)
- `GET /api/v1/units` — public, no auth required; used by guest browse page
- Unit status transitions: `available → reserved → occupied → available`
- `frontend/index.html` — public unit cards from live API
- `frontend/manager/properties.html` — property cards, unit tables per property, kebab menus, batch delete

---

## ✅ Phase 3 — Applications & Document Uploads

- `POST /api/v1/applications` — tenant reserves unit (status → reserved, creates APPLICATION row)
- `POST /api/v1/applications/:id/documents` — multipart upload → GCS → APPLICATION_DOCUMENTS row
- `PATCH /api/v1/applications/:id` — manager approves / rejects / sets under_review / withdraws approval
- Auto-expire logic: 7-business-day hold; expired applications release unit back to available
- `GET /api/v1/users/pending` — lists unverified tenant accounts for manager review
- `PATCH /api/v1/users/:id/verify` — manager verifies or rejects new tenant registration
- `frontend/manager/applications.html` — tabbed by status (pending / under review / approved / rejected / expired), document viewer, approve/reject modal
- `frontend/manager/tenants.html` — Active Tenants tab (live scores from analytics API) + Pending Verification tab
- `frontend/tenant/browse.html` — live unit cards, Reserve button for logged-in tenants
- `frontend/tenant/dashboard.html` — live application status card

---

## ✅ Phase 4 — Leases & E-Signature

- Documenso integration: auto-generate lease document on application approval, send for tenant signing
- Webhook handler: marks `tenant_signed_at` / `manager_signed_at`, activates lease on both-party sign
- On lease activation: unit status → occupied, first invoice auto-generated
- Offline PDF upload path: manager uploads pre-signed PDF to GCS, bypasses Documenso
- `GET /api/v1/leases` — sorted by `end_date ASC`, includes days remaining and score for color coding
- 60-day expiry warning: `POST /api/v1/leases/check-expiry` (Cloud Scheduler target, deduped per 7 days)
- `frontend/manager/leases.html` — 60-day amber warning rows, expired red rows, score-colored renewal button, terminate modal
- `frontend/tenant/lease.html` — lease details, days remaining, signed PDF download, tenant upload section

---

## ✅ Phase 5 — Invoices & Payment Tracking

- Invoice auto-generation on lease activation + monthly via `POST /api/v1/payments/invoices/generate`
- `POST /api/v1/payments/invoices/mark-overdue` — marks pending invoices past grace deadline as overdue, sends MailerSend alert
- `POST /api/v1/payments` — tenant submits proof (multipart → GCS); allows pending and overdue invoices; blocks duplicate pending_verification submission; computes `is_within_grace` and `late_fee_applied`
- `POST /api/v1/payments/record` — manager records cash/in-person payment, immediately verified
- `PATCH /api/v1/payments/:id/verify` — marks verified, invoice paid, triggers score recalculation, sends MailerSend email
- `PATCH /api/v1/payments/:id/reject` — marks rejected, sends MailerSend rejection email with reason
- Escalation: 3+ consecutive late payments → MailerSend escalation alert to manager
- `POST /api/v1/payments/invoices/:id/remind` — sends MailerSend payment reminder to tenant
- Late fee rate is per-lease (0–100%), configurable by manager when creating lease
- `frontend/manager/payments.html` — invoice and payment tabs, verify/reject modal, proof viewer, record payment modal
- `frontend/tenant/payments.html` — invoice list, payment form with proof upload, payment history

---

## ✅ Phase 6 — Analytics Engine (DSS)

- `backend/utils/analyticsEngine.js` — pure `computeScore()` function + `recalculateTenantScore()` orchestrator
- Formula: `Score = (payment_rate × 0.60) + (min(months/24, 1) × 100 × 0.40)`
- Classification: HIGH ≥ 80 · MEDIUM 60–79 · LOW < 60
- Score auto-triggered (non-fatal) on every verified payment and manager-recorded payment
- `POST /api/v1/analytics/recalculate-all` — backfills scores for all tenants with active/expired leases
- `GET /api/v1/analytics/tenants/:id` — full analytics profile for one tenant
- `GET /api/v1/analytics/dashboard` — aggregate data: tenant list with scores, payment behavior (last 6 months), score distribution
- Tenants **cannot** see their own score — route and UI both enforce this
- Score is **never** set manually — only computed by analyticsEngine.js from verified PAYMENTS + LEASES data
- `frontend/manager/tenant-analytics.html` — half-doughnut gauge, payment rate (60%) + duration (40%) breakdown, DSS formula box, recommendation banner, score history table, Recalculate button
- `frontend/manager/analytics-dashboard.html` — payment behavior chart, score distribution doughnut, tenant continuity chart, composite score grid, maintenance resolution table, Recalculate All button

---

## ✅ Phase 7 — Maintenance Requests

- `POST /api/v1/maintenance` — tenant files request (description + urgency + optional GCS photo)
- `POST /api/v1/maintenance/log` — manager logs request on behalf of tenant (offline/verbal reports)
- `PATCH /api/v1/maintenance/:id` — manager assigns staff name and updates status
- Resolution time auto-computed (`DATEDIFF(resolved_at, filed_at)`) when status → resolved
- Maintenance data feeds Analytics Dashboard as contextual data only — does **not** affect composite score
- `frontend/manager/maintenance.html` — stats row, urgency + status filter tabs, assign/update modal, log request modal
- `frontend/tenant/maintenance.html` — ticket cards with color-coded urgency borders, new request modal with photo upload

---

## ✅ Phase 8 — Notifications & Email

- `backend/utils/notifier.js` — writes to NOTIFICATIONS table (TiDB) + Firebase Realtime DB for live bell badge
- `backend/utils/mailer.js` — MailerSend HTTP wrapper; gracefully skips all sends if API key not set
- In-app notification bell wired in `layout.js` for both manager sidebar and tenant navbar with live Firebase badge update
- **10 email templates via MailerSend:** account verified, application approved/rejected, lease terminated, lease signed (manager), payment verified/rejected, invoice overdue, escalation alert (3+ consecutive late), admin OTP (2FA), password reset OTP
- **In-app notifications for all key events:** payment verified/rejected/overdue, lease terminated, lease signed, application approved/rejected/under review, account verified, maintenance status update, 60-day expiry warning
- Cloud Pub/Sub removed — replaced by direct non-fatal controller calls to notifier.js + mailer.js
- `GET /api/v1/notifications` — user reads own notification list
- `PATCH /api/v1/notifications/:id/read` + `PATCH /api/v1/notifications/read-all` — mark read
- `GET /api/v1/notifications/unread-count` — used by navbar bell badge

---

## ✅ Phase 9 — Manager Dashboard Aggregations

- `GET /api/v1/dashboard/summary` — 6 parallel SQL queries: occupancy rate, rent collected (current billing month), overdue count, avg score + distribution, open tickets, monthly chart data
- Supports `?year=YYYY` query param for monthly bar chart; stat cards always reflect current live state
- `frontend/manager/dashboard.html` — 2×3 KPI cards with progress bars, dynamic year dropdown, peso-formatted values, score distribution badges
- Analytics dashboard stat cards also wired to this endpoint

---

## ✅ Post-Phase 9 — Auth Enhancements & Admin User Management

### System Admin — User Management
- `PATCH /api/v1/admin/users/:id` — admin edits any user's full name, email, mobile, password
- `PATCH /api/v1/admin/users/:id/verify` — admin directly verifies or unverifies any tenant account
- `PATCH /api/v1/admin/users/:id/status` — admin deactivates or reactivates any account (reversible)
- `GET /api/v1/admin/audit-logs` — paginated audit log viewer with action and entity filters
- `frontend/manager/user-management.html` — full user table, edit modal, verify/unverify buttons, deactivate/reactivate toggle
- `frontend/manager/audit-logs.html` — paginated audit log table with filters

### Tenant & Manager — Profile Self-Service
- Profile modal in `layout.js` (shared by all roles): edit email, mobile, change password
- Avatar upload with Cropper.js crop modal (1:1 circular mask, zoom/rotate controls); crop is applied before upload; actual GCS upload is deferred until "Save Changes" is clicked
- Forgot password: email OTP → verify → set new password, fully on `login.html`

---

## Infrastructure Status

| Service | Status | Notes |
|---------|--------|-------|
| TiDB Cloud Serverless | ✅ Live | All 13 tables, SSL connection |
| Firebase Auth + Realtime DB | ✅ Live | OTP storage, in-app notifications |
| Google Cloud Storage | ✅ Live | Bucket: `prms-files`, ADC auth via gcloud |
| Documenso | ✅ Configured | API key set, tenant-only signing flow tested |
| MailerSend | ✅ Live | Trial plan, test domain, 10 email templates active |
| Cloud Run | ⏳ Post-UAT | Deployment phase — system runs locally via `npm run dev` for UAT |
| Cloud Scheduler | ⏳ Post-UAT | Endpoints ready; trigger manually via Postman during UAT |
| Cloud Pub/Sub | ❌ Removed | Replaced by direct controller calls — not needed |

---

## Up Next (Post-UAT)

1. **Reset test data** before UAT session — truncate PAYMENTS, INVOICES, MAINTENANCE_REQUESTS, TENANT_ANALYTICS, NOTIFICATIONS, APPLICATIONS, LEASES while keeping USERS, PROPERTIES, UNITS
2. **Merge `rence` → `main`** — tag as `v1.0.0-uat` for thesis submission
3. **Deploy to Cloud Run** — public URL for post-UAT access
4. **Configure Cloud Scheduler** — automate monthly invoice generation and 60-day expiry checks
