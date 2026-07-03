# Cloud-Based Property Rental Management System with Tenant Analytics

## Project Identity
- **Full Title:** Cloud-Based Property Rental Management System with Tenant Analytics
- **Course:** Thesis | Mapúa University – Makati
- **Team:** Del Rosario, Sampoleo, Mirchandani
- **UAT Client:** Sir Alvin Del Mundo (Property Manager, Metro Manila)
- **Scope:** Single-operator system for one property manager managing mixed-type units across Metro Manila
- **Type:** Full production web application (not a prototype)

---

## Tech Stack

### Frontend
- HTML5, CSS3, Bootstrap 5, JavaScript (vanilla)
- Chart.js — for all analytics dashboard visualizations
- Responsive design — must work on desktop and mobile browsers

### Backend
- Node.js + Express.js
- REST API architecture with JSON data exchange
- JWT authentication for all protected routes
- RBAC (Role-Based Access Control) enforced at route/middleware level

### Databases
- **TiDB Cloud Serverless** (MySQL-compatible) — all structured relational data: tenants, leases, invoices, payments, applications, maintenance requests, analytics
- **Firebase Realtime Database** — real-time operations: notifications, messaging, live dashboard sync, session state

### File Storage
- **Google Cloud Storage (GCS)** — stores all uploaded files: lease PDFs, payment proofs, government IDs, maintenance photos
- AES-256 encryption at rest for all GCS buckets
- All file references stored as URLs/paths in TiDB Cloud

### Cloud Infrastructure (GCP)
- **Cloud Run** — hosts the Node.js/Express.js backend as serverless containers (auto-scales to zero)
- **Firebase Authentication** — JWT token issuance, session management
- **Cloud Scheduler** — automated rent invoice generation and lease expiry reminders (cron)
- **Cloud IAP** — identity-aware access control before requests reach application layer
- **Cloud Armor** — DDoS protection and web application firewall
- **Cloud Load Balancer** — SSL termination and routing
- **Cloud Logging + Cloud Monitoring** — audit logging, anomaly detection, system health
- **Secret Manager** — credential storage
- **Cloud KMS** — AES-256 encryption key management

### Third-Party Services
- **Documenso** — e-signature API (REST/OAuth2) for digital lease signing
- **MailerSend** — email notifications (payment reminders, lease activation, overdue alerts)
- All third-party connections use HTTPS endpoints and SSL

### Security
- TLS 1.3 for all data in transit
- AES-256 for all data at rest (GCS)
- TiDB Cloud connections via SSL
- Email OTP 2FA enforced for System Administrator accounts only (implemented in auth flow)
- JWT-based authentication for all other roles
- All critical events logged in AUDIT_LOGS table

---

## User Roles & Access Control

| Role | Access Level | Primary Responsibility |
|------|-------------|----------------------|
| **Guest** | Browse only — no login required | View available unit listings |
| **Tenant** | Tenant Portal only | Apply, view lease, submit payments, file maintenance |
| **Property Manager** | All operational modules | Full system operations except admin functions |
| **System Administrator** | Full system access + admin functions | User verification, audit logs, system config |

### Important RBAC Rules
- Guests cannot submit applications or access any transactional features
- Tenants CANNOT see their own analytics score — manager-only data
- Tenants can only see their own data — never other tenants' data
- Analytics dashboard and DSS outputs are restricted to Property Manager and System Admin
- Verified records (signed leases, confirmed payments) are locked from modification
- Manager can perform actions on behalf of tenant (record payment, create profile, upload docs, log maintenance, upload offline lease)

---

## Database Schema (13 Tables — TiDB Cloud/MySQL-compatible)

### USERS
```sql
user_id       VARCHAR(36) PK
full_name     VARCHAR(100)
email         VARCHAR(100) UNIQUE
mobile_number VARCHAR(20)
password_hash VARCHAR(255)
role          ENUM('tenant','property_manager','system_admin')
is_verified   BOOLEAN
is_active     BOOLEAN
created_at    TIMESTAMP
updated_at    TIMESTAMP
```

### PROPERTIES
```sql
property_id   VARCHAR(36) PK
manager_id    VARCHAR(36) FK → USERS
property_name VARCHAR(100)
address       VARCHAR(255)
property_type ENUM('apartment','condo','house','commercial')
created_at    TIMESTAMP
```

### UNITS
```sql
unit_id        VARCHAR(36) PK
property_id    VARCHAR(36) FK → PROPERTIES
unit_name      VARCHAR(50)
unit_type      ENUM('studio','1br','2br','3br','commercial')
floor_area_sqm DECIMAL(6,2)
floor_number   INT
monthly_rent   DECIMAL(10,2)
status         ENUM('available','reserved','occupied','inactive')
created_at     TIMESTAMP
```

### APPLICATIONS
```sql
application_id VARCHAR(36) PK
unit_id        VARCHAR(36) FK → UNITS
tenant_id      VARCHAR(36) FK → USERS
processed_by   VARCHAR(36) FK → USERS (Property Manager)
status         ENUM('pending','under_review','approved','rejected','expired')
submitted_at   TIMESTAMP
expiry_date    TIMESTAMP
notes          TEXT
```

### APPLICATION_DOCUMENTS
```sql
document_id    VARCHAR(36) PK
application_id VARCHAR(36) FK → APPLICATIONS
document_type  ENUM('gov_id','proof_of_income','employment_cert','reference','other')
file_url       VARCHAR(500)  -- GCS path
uploaded_at    TIMESTAMP
```

### LEASES
```sql
lease_id            VARCHAR(36) PK
application_id      VARCHAR(36) FK → APPLICATIONS
unit_id             VARCHAR(36) FK → UNITS
tenant_id           VARCHAR(36) FK → USERS
manager_id          VARCHAR(36) FK → USERS
start_date          DATE
end_date            DATE
monthly_rent        DECIMAL(10,2)
grace_period_days   INT  -- configurable 1-5 days by manager
security_deposit    DECIMAL(10,2)
status              ENUM('pending_signature','active','expired','terminated')
documenso_doc_id    VARCHAR(100)  -- Documenso reference
signed_document_url VARCHAR(500)  -- GCS path to signed PDF
tenant_signed_at    TIMESTAMP
manager_signed_at   TIMESTAMP
created_at          TIMESTAMP
```

### INVOICES
```sql
invoice_id    VARCHAR(36) PK
lease_id      VARCHAR(36) FK → LEASES
tenant_id     VARCHAR(36) FK → USERS
amount_due    DECIMAL(10,2)
due_date      DATE
billing_month VARCHAR(7)  -- format: YYYY-MM
status        ENUM('pending','paid','overdue','cancelled')
generated_at  TIMESTAMP
```

### PAYMENTS
```sql
payment_id       VARCHAR(36) PK
invoice_id       VARCHAR(36) FK → INVOICES
tenant_id        VARCHAR(36) FK → USERS
verified_by      VARCHAR(36) FK → USERS (Property Manager)
amount_paid      DECIMAL(10,2)
payment_method   ENUM('gcash','bank_transfer','cash','maya')
proof_file_url   VARCHAR(500)  -- GCS path to receipt/screenshot
is_within_grace  BOOLEAN
late_fee_applied DECIMAL(10,2)
status           ENUM('pending_verification','verified','rejected')
submitted_at     TIMESTAMP
verified_at      TIMESTAMP
```

### MAINTENANCE_REQUESTS
```sql
request_id           VARCHAR(36) PK
unit_id              VARCHAR(36) FK → UNITS
tenant_id            VARCHAR(36) FK → USERS
reported_by          VARCHAR(36) FK → USERS  -- may differ from tenant_id if manager filed
assigned_to_name     VARCHAR(100)             -- maintenance staff name (free text, not a system user)
description          TEXT
urgency_level        ENUM('low','medium','high')
status               ENUM('pending','in_progress','resolved')
resolution_notes     TEXT
resolution_time_days INT  -- computed when resolved
filed_at             TIMESTAMP
resolved_at          TIMESTAMP
```

### TENANT_ANALYTICS
```sql
analytics_id             VARCHAR(36) PK
tenant_id                VARCHAR(36) FK → USERS
lease_id                 VARCHAR(36) FK → LEASES
payment_rate             DECIMAL(5,2)  -- (on_time_payments / total_payments) × 100
tenancy_duration_months  INT           -- computed from lease start/end dates
on_time_payments         INT
total_payments           INT
composite_score          DECIMAL(5,2)  -- see DSS formula below
score_classification     ENUM('high','medium','low')
last_computed_at         TIMESTAMP
```

### MESSAGES
```sql
message_id  VARCHAR(36) PK
sender_id   VARCHAR(36) FK → USERS
receiver_id VARCHAR(36) FK → USERS
lease_id    VARCHAR(36) FK → LEASES
content     TEXT
is_read     BOOLEAN
sent_at     TIMESTAMP
```

### NOTIFICATIONS
```sql
notification_id VARCHAR(36) PK
user_id         VARCHAR(36) FK → USERS
type            ENUM('payment_reminder','lease_activation','maintenance_update','application_status','system_alert')
message         TEXT
reference_id    VARCHAR(36)  -- ID of the related entity
is_read         BOOLEAN
sent_via        ENUM('in_app','email','both')
created_at      TIMESTAMP
```

### AUDIT_LOGS
```sql
log_id      VARCHAR(36) PK
user_id     VARCHAR(36) FK → USERS
action      VARCHAR(100)
entity_type VARCHAR(50)
entity_id   VARCHAR(36)
old_values  JSON
new_values  JSON
ip_address  VARCHAR(45)
created_at  TIMESTAMP
```

---

## DSS (Decision Support System) — Core Logic

### Composite Score Formula
```
Score = (Payment Rate × 0.60) + (Tenancy Duration Score × 0.40)

Payment Rate = (on_time_payments / total_payments) × 100
Tenancy Duration Score = min(tenancy_duration_months / 24, 1) × 100
```

### Score Classification
| Score Range | Classification | System Recommendation |
|-------------|---------------|----------------------|
| ≥ 80 | HIGH | Recommended for renewal |
| 60 – 79 | MEDIUM | Conditional review recommended |
| < 60 | LOW | Non-renewal advised |

### Sample Computation
- On-time payments: 9 out of 10 → Payment Rate = 90
- Tenancy duration: 18 months → Duration Score = (18/24) × 100 = 75
- Composite Score = (90 × 0.60) + (75 × 0.40) = 54 + 30 = **84 → HIGH**

### Score Recalculation Triggers
- Every verified payment recorded
- New lease period begins
- Score is NEVER manually edited — always computed from data

### Important DSS Rules
- Score is a decision SUPPORT tool — manager retains final authority on all decisions
- Maintenance request frequency is a STANDALONE indicator — NOT included in composite score formula
- Maintenance data appears on Analytics Dashboard as context only — does not affect score
- Tenants do NOT see their own score or classification — manager-only
- First-time applicants (no prior history) → provisional screening (document-based, no score available)

### DSS Decision Tree Sections
- **Section 0** — Reservation & Cancellation: unit holds for 7 business days during evaluation
- **Section 1** — Tenant Screening: new vs. returning tenant logic
- **Section 2** — Payment Monitoring: On Time → Late (Grace) → Late → Overdue → Escalation
- **Section 2B** — Maintenance (parallel process, does not gate payment or renewal flow)
- **Section 3** — Lease Renewal: 60-day early warning, color-coded renewal button by score
- **Score Recalculation Cycle** — triggered on verified payment or new lease period

### Payment Escalation Rules
- Grace period: 1–5 days (configurable by manager per lease)
- Payments within grace period: counted as ON TIME for analytics
- 3+ consecutive late payments → escalation alert to manager + analytics dashboard flag
- Overdue triggers: MailerSend email + Firebase in-app notification to both tenant and manager

---

## System Modules & Screens

### Manager-Side Screens
1. **Login Screen** (Fig 9.1) — all roles, RBAC redirect on login
2. **Registration Screen** (Fig 9.2) — tenant account creation, pending verification
3. **Manager Dashboard** (Fig 10) — occupancy rate, rent collected, overdue count, avg score, open tickets, monthly chart, score distribution
4. **Property & Unit Management** (Fig 11) — property cards, unit table, status: available/reserved/occupied/inactive
5. **Tenant Management** (Fig 12.1) — all active tenants, color-coded score badges, drill-down to analytics profile
6. **Application Review** (Fig 12.2) — pending applications, document count, approve/reject actions
7. **Tenant Analytics Profile** (Fig 13) — circular score gauge, payment rate (60%), tenancy duration (40%), system recommendation, formula shown, score trigger log
8. **Analytics Dashboard** (Fig 14) — payment behavior chart, tenant continuity chart, composite score grid (all tenants), maintenance resolution table
9. **Lease Management** (Fig 15) — sorted by expiry ASC, 60-day amber warning, expired red, color-coded renewal button
10. **Payment Tracking** (Fig 16) — monthly summary cards, payment table, status filter, Remind button for overdue
11. **Maintenance Request Management** (Fig 17) — all tickets, urgency, status, Assign/Update buttons, ref numbers

### Tenant Portal Screens (all optional — system functions without tenant engagement)
12. **Tenant Dashboard** (Fig 18) — assigned unit, days remaining, next payment due, open tickets, recent activity
13. **Tenant Browse Screen** (Fig 19) — available units only, Reserve button → DSS Section 0
14. **My Lease Screen** (Fig 20) — lease details, days remaining, signed PDF download
15. **Tenant Payment Screen** (Fig 21) — next due amount, payment methods (GCash/bank transfer/cash/Maya), payment history, upload proof
16. **Tenant Maintenance Request Screen** (Fig 22) — view tickets, submit new request (description + urgency + photo)

---

## Key Business Rules

### Unit Status Flow
`available → reserved (application submitted) → occupied (lease activated) → available (lease expired/terminated)`

### Application Rules
- Unit held for 7 business days during evaluation
- Only one application can be approved per unit at a time
- Expired applications automatically release unit back to available
- Documents required: government ID, proof of income, employment certificate, reference

### Lease Rules
- Auto-generated from template on application approval
- Both parties must sign via Documenso before lease activates
- Signed leases are locked from modification
- Lease activates unit status → Occupied and triggers first invoice generation

### Payment Rules
- Invoices auto-generated by Cloud Scheduler on billing cycle
- Accepted methods: GCash, Bank Transfer, Cash, Maya
- Tenant uploads proof → Manager verifies → Payment marked as verified
- Manager can record payment on behalf of tenant (cash/in-person)
- Only verified payments count toward analytics score

### Maintenance Rules
- Tenant files request with description, urgency, photos
- Manager assigns personnel
- Resolution time tracked from filed_at to resolved_at
- Data feeds Analytics Dashboard (contextual only, not in score formula)
- Manager can log request on behalf of tenant (offline/verbal reports)

---

## RA 10173 (Data Privacy Act) Compliance Requirements

- Privacy-by-design — data protection embedded at architecture level
- Informed consent checkbox at registration (Section 12, RA 10173)
- Role-based access — users only access their own relevant data
- All PII encrypted: AES-256 at rest, TLS 1.3 in transit
- Audit logs maintained for: login events, data access, lease signings, payment uploads, admin actions
- Tenants can access and request correction of their data (Section 16, RA 10173)
- Security breach → notify NPC and affected users (Section 20(f), RA 10173)
- System Admin designated as personal information controller
- Data retention schedule documented; automated daily backups
- No cross-landlord data sharing — data is strictly per-operator

---

## Project Folder Structure

```
property-rental-management-system/   ← project root
├── CLAUDE.md
├── README.md
├── .gitignore
├── .env                              ← never commit (see .env.example)
├── .env.example
├── package.json                      ← backend Node.js project root
│
├── backend/
│   ├── server.js                     ← Express entry point; serves ../frontend as static
│   ├── config/
│   │   ├── db.js                     ← TiDB Cloud MySQL connection
│   │   ├── firebase.js               ← Firebase Admin SDK
│   │   └── gcs.js                    ← Google Cloud Storage client
│   ├── controllers/                  ← camelCase.controller.js
│   ├── routes/                       ← camelCase.routes.js
│   ├── middleware/
│   │   ├── auth.middleware.js        ← JWT verification
│   │   └── rbac.middleware.js        ← role-based access control
│   ├── models/                       ← PascalCase.model.js (query helpers)
│   └── utils/                        ← helpers (analytics engine, mailer, etc.)
│
└── frontend/                         ← served as Express static directory
    ├── index.html                    ← Guest: public unit browsing
    ├── login.html                    ← All roles: login (Fig 9.1)
    ├── register.html                 ← Tenant: self-registration (Fig 9.2)
    │
    ├── manager/                      ← Property Manager + System Admin screens
    │   ├── dashboard.html            ← Fig 10
    │   ├── properties.html           ← Fig 11
    │   ├── tenants.html              ← Fig 12.1
    │   ├── applications.html         ← Fig 12.2
    │   ├── tenant-analytics.html     ← Fig 13  (?id=<user_id>)
    │   ├── analytics-dashboard.html  ← Fig 14
    │   ├── leases.html               ← Fig 15
    │   ├── payments.html             ← Fig 16
    │   └── maintenance.html          ← Fig 17
    │
    ├── tenant/                       ← Tenant Portal screens
    │   ├── dashboard.html            ← Fig 18
    │   ├── browse.html               ← Fig 19 (authenticated, Reserve active)
    │   ├── lease.html                ← Fig 20
    │   ├── payments.html             ← Fig 21
    │   └── maintenance.html          ← Fig 22
    │
    └── assets/
        ├── css/
        │   ├── main.css              ← shared styles (sidebar, auth, score badges)
        │   └── dashboard.css         ← stat cards, chart containers, score gauge
        ├── js/
        │   ├── auth.js               ← JWT storage, requireRole(), logout()
        │   ├── api.js                ← fetch wrapper → /api/v1/
        │   └── layout.js             ← injects manager sidebar + tenant navbar
        └── img/                      ← static images and icons
```

### Running the Frontend During Development
```bash
# Option A: once Express backend is wired up
npm run dev             # node --watch backend/server.js → localhost:3000

# Option B: frontend only, no backend needed
npm run dev:frontend    # npx serve frontend -p 3000
# Open: http://localhost:3000/login.html
```

---

## Environment Variables

All credentials live in `.env` (never committed). Copy `.env.example` to get started.
Each variable below maps to a specific cloud service or config value.

### Server
| Variable | Required | Notes |
|----------|----------|-------|
| `PORT` | No | Defaults to `3000` |
| `NODE_ENV` | Yes | `development` or `production` |

### TiDB Cloud (MySQL-compatible)
| Variable | Required | Notes |
|----------|----------|-------|
| `DATABASE_URL` | Yes | Full connection string — get from TiDB Cloud dashboard → your cluster → Connect → Node.js. Must include `?ssl={"rejectUnauthorized":true}` |

### Firebase Admin SDK
Used for: JWT verification, user management, Realtime Database writes.
Download the service account JSON from Firebase Console → Project Settings → Service Accounts → Generate new private key.

| Variable | Required | Notes |
|----------|----------|-------|
| `FIREBASE_PROJECT_ID` | Yes | Found in Firebase project settings |
| `FIREBASE_CLIENT_EMAIL` | Yes | From service account JSON |
| `FIREBASE_PRIVATE_KEY` | Yes | From service account JSON — include `\n` line breaks |
| `FIREBASE_DATABASE_URL` | Yes | Format: `https://<project-id>-default-rtdb.firebaseio.com` |

### Google Cloud Storage
Used for: lease PDFs, payment proofs, government IDs, maintenance photos.
Create a GCS bucket with Uniform access control and AES-256 encryption at rest.

| Variable | Required | Notes |
|----------|----------|-------|
| `GCS_BUCKET_NAME` | Yes | Name of the GCS bucket |
| `GCS_PROJECT_ID` | Yes | GCP project ID |
| `GOOGLE_APPLICATION_CREDENTIALS` | Yes | Path to service account JSON file (e.g. `./service-account.json`) — never commit this file |

### JWT
| Variable | Required | Notes |
|----------|----------|-------|
| `JWT_SECRET` | Yes | Strong random string — use `openssl rand -base64 64` to generate |
| `JWT_EXPIRES_IN` | No | Defaults to `7d` |

### Documenso (e-signature)
Used for: digital lease signing. Get API key from Documenso dashboard → Settings → API.

| Variable | Required | Notes |
|----------|----------|-------|
| `DOCUMENSO_API_KEY` | Yes | Bearer token for Documenso REST API |
| `DOCUMENSO_API_URL` | No | Defaults to `https://app.documenso.com/api/v1` |

### MailerSend
Used for: payment reminders, overdue alerts, lease activation emails, account verification.
Get API key from MailerSend → Email → API Tokens.

| Variable | Required | Notes |
|----------|----------|-------|
| `MAILERSEND_API_KEY` | Yes | From MailerSend dashboard |
| `MAILERSEND_FROM_EMAIL` | Yes | Must be a verified sender domain in MailerSend |
| `MAILERSEND_FROM_NAME` | No | Defaults to `PropRMS` |

---

## Backend Build Order

Build the backend in this sequence — each phase depends on what came before it.
Do **not** skip ahead; building payments before auth means rewriting auth middleware later.

### Phase 1 — Auth Foundation
**Files:** `auth.routes.js`, `auth.controller.js`, `auth.middleware.js`, `rbac.middleware.js`, `User.model.js`
- `POST /api/v1/auth/register` — bcrypt hash, create USERS row, pending verification
- `POST /api/v1/auth/login` — Firebase Auth token issuance, return JWT + role
- JWT middleware (`auth.middleware.js`) — verifies Bearer token on all protected routes
- RBAC middleware (`rbac.middleware.js`) — `allowRoles(...roles)` factory used on every route

**Why first:** Every other route depends on auth middleware. Nothing else can be tested without it.

### Phase 2 — Properties & Units
**Files:** `property.routes.js`, `property.controller.js`, `unit.routes.js`, `unit.controller.js`, `Property.model.js`, `Unit.model.js`
- Full CRUD for PROPERTIES and UNITS
- `GET /api/v1/units?status=available` — public route (no auth) for guest browse page
- Unit status transitions: `available → reserved → occupied → available`

**Why second:** Applications and leases require units to exist. The public browse page (`frontend/index.html`) also needs this endpoint to show anything.

### Phase 3 — Applications & Document Uploads
**Files:** `application.routes.js`, `application.controller.js`, `Application.model.js`, `gcs.js`
- Wire up GCS client (`backend/config/gcs.js`) — all file uploads go through here
- `POST /api/v1/applications` — tenant reserves unit (sets status → `reserved`, creates APPLICATION row)
- `POST /api/v1/applications/:id/documents` — multipart upload → GCS → store URL in APPLICATION_DOCUMENTS
- `PATCH /api/v1/applications/:id` — manager approves/rejects (status transitions, audit log)
- 7-business-day expiry logic — Cloud Scheduler or cron job to auto-expire and release unit

**Why third:** Leases are generated from approved applications. GCS config is needed for all subsequent file upload features.

### Phase 4 — Leases & E-Signature
**Files:** `lease.routes.js`, `lease.controller.js`, `Lease.model.js`, `documenso.js` (util)
- Auto-generate lease from approved application via Documenso API (create document → send for signing)
- Webhook from Documenso → mark `tenant_signed_at` / `manager_signed_at`, update status → `active`
- On lease activation: set unit status → `occupied`, generate first INVOICE row
- `GET /api/v1/leases` — manager list (sorted by `end_date ASC`, includes days-remaining and score for color coding)
- Offline lease upload — manager uploads pre-signed PDF directly to GCS, bypasses Documenso

**Why fourth:** Invoices and payments require an active lease. The Documenso webhook must be set up before testing end-to-end.

### Phase 5 — Invoices & Payment Tracking
**Files:** `payment.routes.js`, `payment.controller.js`, `Payment.model.js`, `invoice.model.js`, `mailer.js` (util)
- Cloud Scheduler trigger → auto-generate monthly INVOICE rows for all active leases
- `POST /api/v1/tenant/payments` — tenant uploads proof (multipart → GCS)
- `PATCH /api/v1/payments/:id` — manager verifies/rejects (triggers score recalculation on verify)
- Grace period logic: compare `submitted_at` to `due_date + grace_period_days` → set `is_within_grace`
- Late fee logic: compute and store `late_fee_applied` when outside grace period
- Overdue escalation: 3+ consecutive late payments → flag in analytics + MailerSend alert
- `POST /api/v1/payments/:id/remind` — sends MailerSend reminder to tenant

**Why fifth:** Payments are the primary trigger for analytics score recalculation. Must be stable before building analytics.

### Phase 6 — Analytics Engine (DSS)
**Files:** `analytics.routes.js`, `analytics.controller.js`, `Analytics.model.js`, `analyticsEngine.js` (util)
- `analyticsEngine.js` — pure function: takes tenant payment history + lease dates → returns score
  ```
  Score = (payment_rate × 0.60) + (min(months/24, 1) × 100 × 0.40)
  ```
- Called automatically every time a payment is verified (Phase 5 controller calls it)
- Writes result to TENANT_ANALYTICS with `last_computed_at` timestamp
- Score is NEVER set manually — only via this engine
- `GET /api/v1/tenants/:id/analytics` — full analytics profile for one tenant (Fig 13)
- `GET /api/v1/analytics/dashboard` — aggregate data for all tenants (Fig 14)

**Why sixth:** Depends on verified payment data from Phase 5. Dashboard charts are meaningless without real score data.

### Phase 7 — Maintenance Requests
**Files:** `maintenance.routes.js`, `maintenance.controller.js`, `Maintenance.model.js`
- `POST /api/v1/tenant/maintenance` — tenant files request (multipart photo → GCS)
- `PATCH /api/v1/maintenance/:id` — manager assigns + updates status
- Resolution time auto-computed: `resolved_at - filed_at` in days
- Maintenance data feeds analytics dashboard as **contextual only** — does NOT affect composite score

**Why seventh:** Relatively independent of the payment/lease chain. Can be built in parallel with Phase 6 if needed.

### Phase 8 — Notifications & Email
**Files:** `notification.routes.js`, `notification.controller.js`, `notifier.js` (util), `mailer.js` (util)
- Firebase Realtime Database writes for in-app notifications (payment status, maintenance updates, lease alerts)
- Direct controller calls to `notifier.js` + `mailer.js` — no Pub/Sub intermediary (removed for simplicity)
- `GET /api/v1/notifications` — tenant/manager reads their notification list
- 60-day lease expiry warning via `POST /leases/check-expiry` (Cloud Scheduler endpoint)

**Why last:** Notifications enhance every other module. Build them last so you know exactly what events need to be published.

### Phase 9 — Dashboard Aggregations
**Files:** `dashboard.routes.js`, `dashboard.controller.js`
- `GET /api/v1/dashboard/summary` — powers the Manager Dashboard (Fig 10): occupancy rate, rent collected, overdue count, avg score, open tickets, score distribution
- All values are computed aggregations over existing PAYMENTS, LEASES, UNITS, TENANT_ANALYTICS data — no new tables needed

**Why last:** Pure read aggregations over data that all other phases produce. Build this last and it works immediately.

---

## Coding Conventions

### API Structure
- All API routes prefixed with `/api/v1/`
- Authentication routes: `/api/v1/auth/`
- All protected routes require JWT middleware
- RBAC middleware runs before route handlers
- Responses use consistent JSON format: `{ success: bool, data: {}, message: '' }`
- HTTP status codes must be semantically correct (200, 201, 400, 401, 403, 404, 500)

### File Naming
- Controllers: `camelCase.controller.js`
- Routes: `camelCase.routes.js`
- Models: `PascalCase.model.js`
- Middleware: `camelCase.middleware.js`
- Frontend pages: `kebab-case.html`
- CSS: `kebab-case.css`

### Database
- All IDs are UUID v4 (VARCHAR 36)
- All timestamps use UTC
- All monetary values are DECIMAL(10,2)
- Soft deletes preferred over hard deletes for compliance (use is_active flag)
- All TiDB Cloud connections must use SSL
- Never store raw passwords — bcrypt hash only

### GCS File Uploads
- Payment proofs: `payments/{user_id}/{timestamp}_{filename}`
- Lease PDFs: `leases/{lease_id}/signed_{timestamp}.pdf`
- Application documents: `applications/{application_id}/{document_type}_{timestamp}`
- Maintenance photos: `maintenance/{request_id}/{timestamp}_{filename}`

### Security
- Never expose user passwords, JWT secrets, or API keys in responses
- Sanitize all user inputs before database queries
- Use parameterized queries — no raw SQL string concatenation
- All file uploads must be validated for type and size before GCS upload
- Audit log entry must be created for every CUD (Create/Update/Delete) operation on sensitive entities

### Analytics Engine
- Score must NEVER be manually set — always computed from PAYMENTS and LEASES data
- Recompute score every time a payment is verified
- Store computed score in TENANT_ANALYTICS table with last_computed_at timestamp
- Score classification thresholds: HIGH ≥ 80, MEDIUM 60–79, LOW < 60

---

## Evaluation Metrics (for UAT)
- **Usability:** Mean SUS score ≥ 68 across all participants
- **Task Efficiency:** Measurable reduction in task completion time vs. manual baseline
- **Analytics Accuracy:** < 5% deviation between system-computed and manually computed scores
- **Decision Influence:** > 50% of participants indicate dashboard influenced their decisions

---

## Out of Scope (Do NOT implement)
- Cross-landlord tenant data sharing — explicitly excluded
- Multi-operator / SaaS architecture — future work
- Native mobile app (iOS/Android) — web-responsive only
- AI/ML-based predictive analytics — DSS is rule-based formula only
- Online payment gateway processing (GCash/Maya API) — tenants upload proof only, no direct payment integration

---
---

# POST-FINAL-DEFENSE REVISIONS (Panel Feedback, June 30, 2026)

The panel approved the thesis "with revision." This section tracks the required system changes, who owns them, how the team keeps changes consistent while only one person has TiDB/GCP production access, and a ready-to-paste Claude Code prompt for each item. Everything above this line is the original system spec — do not contradict it; these are deltas on top of it.

## A. Access & Permission Map

Two categories of resource are effectively single-owner. This is the actual constraint the workflow below is designed around — not a preference, a fact about who has logins.

| Resource | Who has access | What this means for the other two |
|---|---|---|
| **TiDB Cloud Serverless dashboard/connection** | Repo owner only | Nobody else can run `ALTER TABLE`/`CREATE TABLE` against the real DB. Any revision needing a schema change ships as a migration file for the owner to review and run. |
| **GCP project** (Cloud Run, GCS bucket, Firebase console, Cloud Scheduler jobs, Secret Manager) | Repo owner only | Teammates can't deploy or test against the real bucket/scheduler. Build against local stand-ins (below); owner verifies against real services before an item is marked done. |
| **Application code** (backend/frontend) | All 3 | Normal feature work, no special access needed. |

**Local workaround for teammates without DB/GCP access:**
- Run TiDB-compatible local dev: `docker run -p 4000:3306 -e MYSQL_ROOT_PASSWORD=root mysql:8`, point local `.env` `DATABASE_URL` at it, then apply the shared `/migrations` files there.
- For GCS-dependent features, stub `backend/config/gcs.js` behind a local-disk adapter with the same function signature so upload code paths don't change when the real bucket is swapped in.
- For Cloud Scheduler-triggered endpoints (`POST /leases/check-expiry`, invoice generation), just call the endpoint manually/via a local cron for testing — the owner wires the real Scheduler job later.

**Migration workflow (new folder, add to Project Folder Structure):**
```
/migrations/
  001_add_unit_photos_table.sql           ← UNIT_PHOTOS table (REV-10/11)
  002_add_inquiries_table.sql             ← INQUIRIES table (REV-12)
  003_add_lease_upload_notes.sql          ← LEASES.upload_notes column (REV-18)
  004_add_down_payment.sql                ← PAYMENTS/APPLICATIONS down-payment fields (REV-20)
  005_add_transaction_number.sql          ← PAYMENTS.transaction_number column (REV-21)
  006_add_scheduled_maintenance_status.sql ← MAINTENANCE_REQUESTS status ENUM (REV-22)
  007_add_utility_amount.sql              ← INVOICES.utility_amount column (REV-24)
  008_add_resolution_photo.sql            ← MAINTENANCE_REQUESTS.resolution_photo_url column (Item 4)
```
- One file per schema change, sequential numbering, plain SQL (MySQL-compatible since TiDB is wire-compatible).
- Teammate proposes the migration in their PR; repo owner reviews and runs it against TiDB Cloud, then teammates pull the updated schema to their local DB.
- Never hand-edit a table directly in application code without a matching migration file checked in.

## B. Assignment Table

| Item | Owner | Schema change? | Status |
|---|---|---|---|
| REV-10 Photos + baseline details on listing | Praveen Mirchandani | Yes — migration 001 | ✅ Done |
| REV-11 Room photos + browse UI | Praveen Mirchandani | Yes — shares migration 001 | ✅ Done |
| REV-12 Public/private inquiry gap | Praveen Mirchandani | Yes — migration 002 | ✅ Done |
| REV-13 Temporary tenant verification | Praveen Mirchandani | No — audited, already enforced | ✅ Done |
| REV-14 Lease as legal document | Jhun Lawrence Del Rosario | No — routes audited and locked | ✅ Done |
| REV-15 Contract duration accuracy | Jhun Lawrence Del Rosario | No — date math fixed | ✅ Done |
| REV-16 Advance notice in months | Jhun Lawrence Del Rosario | No — configurable threshold + tenant notification wired | ✅ Done |
| REV-17 Lease status shown to tenant | Jhun Lawrence Del Rosario | No — surfaced existing field | ✅ Done |
| REV-18 Lease notes + no deletion | Jhun Lawrence Del Rosario | Yes — migration 003 | ✅ Done |
| REV-19 Late payment flag | Jose Carlos Sampoleo | No — surfaced existing status | ✅ Done |
| REV-20 Down-payment on reservation | Jose Carlos Sampoleo | Yes — migration 004 | ✅ Done |
| REV-21 Transaction number | Jose Carlos Sampoleo | Yes — migration 005 | ✅ Done |
| REV-22 "Scheduled" maintenance status | Jose Carlos Sampoleo | Yes — migration 006 | ✅ Done |
| REV-23 Reservation rules | Jose Carlos Sampoleo | No — policy display + expiry notifications | ✅ Done |
| REV-24 Utility bills | Jose Carlos Sampoleo | Yes — migration 007 | ✅ Done |
| Item 4 Tenant resolution photo for maintenance | Jhun Lawrence Del Rosario | Yes — migration 008 | ✅ Done |
| Item 5 Downloadable dashboard reports (CSV) | Jhun Lawrence Del Rosario | No — client-side only | ✅ Done |
| Item 6 Notify tenant when contract up for renewal | Jhun Lawrence Del Rosario | No — verified covered by REV-16 | ✅ Done |

Cross-checked against the schema and screens already documented above — several panel notes turned out to already be partially built (e.g. `LEASES.status` already exists, `is_verified` already gates tenants, `INVOICES.status = 'overdue'` already flags lateness). Those items are re-scoped below as "surface it" or "enforce it" rather than "build it from scratch."

## C. Per-Item Claude Code Prompts

### Praveen Mirchandani

**REV-10 + REV-11 — Photos and baseline details on listings, room photos, enhanced browse UI**
```
This project has no photo storage for units at all yet — UNITS has no image column and there's no photo table (check backend/models/Unit.model.js and the schema in CLAUDE.md to confirm).
Add a migration in /migrations/ (don't run it against production — the repo owner applies it) creating a UNIT_PHOTOS table: photo_id (VARCHAR 36 PK), unit_id (FK -> UNITS), photo_url (VARCHAR 500, GCS path), is_cover (BOOLEAN), sort_order (INT), uploaded_at (TIMESTAMP).
Add a GCS path convention consistent with the existing ones in CLAUDE.md's "GCS File Uploads" section: units/{unit_id}/{timestamp}_{filename}.
Update backend/controllers/unit.controller.js and Unit.model.js to support uploading multiple photos per unit and require at least one photo + the existing baseline fields (unit_name, unit_type, floor_area_sqm, monthly_rent) before a unit's status can be set to 'available'.
Update frontend/manager/properties.html (Fig 11) to add photo upload, and frontend/index.html (guest browse) + frontend/tenant/browse.html (Fig 19) to show a photo gallery per listing. Follow the existing Bootstrap 5 + vanilla JS patterns already used elsewhere in the frontend — don't introduce a new frontend framework.
Show me the diff before finalizing.
```

**REV-12 — Public and private sections for inquiries and tenants**
```
Guest (public, no login) vs Tenant Portal (private) already exists per CLAUDE.md's User Roles table. Before building anything, check whether there's currently any way for a Guest to inquire about a unit without submitting a full application (MESSAGES table currently requires a lease_id, so it can't be used pre-lease).
If there's no inquiry path for guests, propose the smallest addition that fits the existing schema style — either a lightweight INQUIRIES table (inquiry_id, unit_id, guest_name, guest_contact, message, created_at) or extending MESSAGES to allow a nullable lease_id plus a unit_id for pre-lease inquiries. Present both options with tradeoffs before writing the migration — don't run it against production.
Wire a simple "Inquire" action on frontend/index.html for guests, and a way for the manager to see/respond to inquiries (could live in frontend/manager/applications.html or a new small view — your call, explain why).
```

**REV-13 — New tenant registrations should start as temporary/unverified**
```
USERS.is_verified already exists and Fig 9.2 (register.html) is documented as "pending verification" — so this may already be implemented correctly. Audit, don't assume:
1. Confirm backend/controllers/auth.controller.js sets is_verified = false/0 by default on POST /api/v1/auth/register.
2. Confirm backend/middleware/rbac.middleware.js (or wherever tenant permissions are checked) actually restricts unverified tenants from transactional features (applying, paying, messaging) until a manager verifies them — per the existing rule "Verified records are locked from modification," check there's an equivalent gate for unverified accounts.
3. If either check fails, fix it. If both already pass, report that back — this may be a documentation/UX clarity issue (tenant not being shown their pending status) rather than a logic bug. Check frontend/tenant/dashboard.html for whether a "pending verification" state is shown to the tenant.
No schema change expected — flag me if you find one is actually needed.
```

---

### Jhun Lawrence Del Rosario

**REV-14 — Lease agreement should be treated as a legal document**
```
CLAUDE.md's Lease Rules already states "Signed leases are locked from modification" — this is a documented rule, not a new feature. Audit backend/controllers/lease.controller.js (Phase 4) for every route that can modify or replace a LEASES row after tenant_signed_at/manager_signed_at is set, including the offline lease upload path.
If any route allows overwriting signed_document_url or other fields post-signature without a proper versioning/audit step, fix it: block the modification and require the existing AUDIT_LOGS mechanism (old_values/new_values) to record any manager override instead of a silent overwrite.
Report exactly which routes were non-compliant before your fix.
```

**REV-15 — Contract duration must be accurately reflected**
```
Compare how lease duration is calculated in three places: (1) TENANT_ANALYTICS.tenancy_duration_months via backend/utils/analyticsEngine.js, (2) the "days remaining" shown on frontend/manager/leases.html (Fig 15), and (3) frontend/tenant/lease.html (Fig 20).
Task: find and fix any inconsistency (date math, timezone handling since all timestamps should be UTC per CLAUDE.md, or duration not recalculating when start_date/end_date change). Report the specific inconsistency found before fixing it — don't just rewrite the logic blind.
```

**REV-16 — Notify tenant in advance (in months) before contract termination**
```
CLAUDE.md documents a "60-day early warning" (Section 3, Lease Renewal) already implemented via POST /leases/check-expiry (Cloud Scheduler endpoint, Phase 8), but per its own Phase 8 notes this currently only color-codes the MANAGER's Lease Management screen (Fig 15) — check whether it also actually notifies the TENANT.
Task: (1) change the fixed "60 days" to a months-based, configurable threshold rather than a hardcoded day count — a global config constant is enough unless the panel/adviser wants it configurable per lease (ask if unsure, don't guess). (2) Make sure the check-expiry job also sends an actual tenant-facing notification via backend/utils/notifier.js (Firebase in-app) and backend/utils/mailer.js (MailerSend email), not just a UI color change on the manager side.
NOTIFICATIONS.type is currently an ENUM without a lease-expiry-specific value — decide whether to add 'lease_expiry_warning' to the enum (migration required, don't run it against production) or reuse the existing 'system_alert' value. State which you chose and why.
```

**REV-17 — Add lease status visible to tenant**
```
LEASES.status already exists (ENUM: pending_signature, active, expired, terminated) — no schema change needed. Check whether frontend/tenant/lease.html (Fig 20) and its backing route (GET /api/v1/leases for the logged-in tenant) actually return and display this field.
Task: if it's missing from the tenant-facing API response or UI, add it — a simple, clearly labeled status badge is enough. Don't add a new column; this is a "surface existing data" fix, not a new feature.
```

**REV-18 — Notes/remarks when a lease is uploaded; do not allow deletion**
```
LEASES has no notes/remarks column. Add a migration in /migrations/ adding a `upload_notes TEXT` column to LEASES (don't run it against production).
Update the lease upload flow (backend/controllers/lease.controller.js, both the Documenso-signed path and the offline-upload path from Phase 4) to accept and store an optional remarks field, and display it in frontend/manager/leases.html.
Separately: audit for any DELETE route or UI action that removes a lease document. Per CLAUDE.md's existing convention ("Soft deletes preferred over hard deletes... use is_active flag"), if a removal capability is genuinely needed operationally (e.g. correcting an accidental duplicate before signing), replace any hard delete with the same is_active-style soft-delete pattern already used elsewhere — never a real DELETE on a signed lease record.
```

---

### Jose Carlos Sampoleo

**REV-19 — Flag when a tenant is late with payment**
```
INVOICES.status already includes 'overdue' and PAYMENTS.is_within_grace already exists per the schema in CLAUDE.md — this data already exists, it just needs to be visible.
Task: add a clear visual badge/indicator wherever payment status is shown: frontend/manager/payments.html (Fig 16), frontend/tenant/payments.html (Fig 21), and the overdue count on frontend/manager/dashboard.html (Fig 10, backed by GET /api/v1/dashboard/summary). Drive it from the existing INVOICES.status field — don't duplicate the late-detection logic in the frontend.
```

**REV-20 — Reservation requires a down-payment** (coordinate with REV-23, same feature area)
```
APPLICATIONS currently has no down-payment fields, and PAYMENTS is only linked to invoice_id (which doesn't exist yet at reservation time, since invoices are generated after lease activation per Phase 5).
Propose one of two approaches before writing code: (a) add down_payment_amount and down_payment_status columns directly to APPLICATIONS, or (b) make invoice_id nullable on PAYMENTS and add application_id + a payment_type ENUM('down_payment','rent') so down-payments reuse the existing tenant-uploads-proof/manager-verifies flow. State which you'd recommend and why, then write it as a migration in /migrations/ — don't run it against production.
Wire it into backend/controllers/application.controller.js (Phase 3) so a reservation isn't considered confirmed (i.e. doesn't block the unit from other applicants) until the down-payment is marked verified.
```

**REV-21 — Capture a transaction number for payments**
```
PAYMENTS has payment_method and proof_file_url but no transaction reference field. Add a migration in /migrations/ adding transaction_number VARCHAR(100) to PAYMENTS — don't run it against production.
Make it a required field in backend/controllers/payment.controller.js when a manager verifies a payment (PATCH /api/v1/payments/:id), and add the input to frontend/manager/payments.html and display it in frontend/tenant/payments.html payment history.
```

**REV-22 — Add "Scheduled" as a maintenance request status**
```
MAINTENANCE_REQUESTS.status is currently ENUM('pending','in_progress','resolved'). Write a migration in /migrations/ that alters it to ENUM('pending','scheduled','in_progress','resolved') — TiDB/MySQL requires MODIFY COLUMN for enum changes. Don't run it against production.
Update backend/controllers/maintenance.controller.js and the status dropdown/filter in frontend/manager/maintenance.html (Fig 17) to include the new value.
```

**REV-23 — Add rules/policies for reservations** (coordinate with REV-20, same feature area)
```
Application/reservation rules already exist per CLAUDE.md: 7-business-day hold, one approved application per unit, auto-expiry releasing the unit (Phase 3, backend/controllers/application.controller.js).
Task: extend this existing expiry logic so a reservation also auto-cancels (or flags for manager review) if the down-payment from REV-20 isn't completed within the same hold window. Don't build a second, separate reservation-state system — hook into the existing expiry job.
```

**REV-24 — Add option to include utility bills**
```
INVOICES has no utility line item. Propose the simpler option first: add a nullable utility_amount DECIMAL(10,2) column to INVOICES via a migration in /migrations/ (don't run it against production), included in the total shown to the tenant. Only propose a separate UTILITY_CHARGES table if the manager needs itemized utility types (water/electric/etc. individually) — ask if that level of detail is required before building the more complex version.
Update the Cloud-Scheduler-driven invoice generation logic (Phase 5) and frontend/manager/payments.html + frontend/tenant/payments.html to include it in amount due.
```
