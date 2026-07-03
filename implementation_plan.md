# Praveen's Post-Defense Revisions (REV-10, REV-11, REV-12, REV-13)

Panel-mandated system changes assigned to **Praveen Mirchandani**. All changes are deltas on top of the existing system spec.

---

## Proposed Changes

### REV-10 + REV-11 — Unit Photos & Enhanced Browse UI

These two revisions are tightly coupled: REV-10 adds photo storage and upload capability, REV-11 shows photos on the public/tenant browse pages.

#### [NEW] [001_add_unit_photos_table.sql](file:///c:/Users/prave/Downloads/cloud-based-property-rental-management-system-with-tenant-analytics-rence%20(1)/cloud-based-property-rental-management-system-with-tenant-analytics-rence/migrations/001_add_unit_photos_table.sql)

New migration file creating the `UNIT_PHOTOS` table:

```sql
CREATE TABLE IF NOT EXISTS UNIT_PHOTOS (
  photo_id    VARCHAR(36) NOT NULL,
  unit_id     VARCHAR(36) NOT NULL,
  photo_url   VARCHAR(500) NOT NULL,   -- GCS path
  is_cover    TINYINT(1) NOT NULL DEFAULT 0,
  sort_order  INT NOT NULL DEFAULT 0,
  uploaded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (photo_id),
  KEY idx_unit_photos_unit (unit_id),
  CONSTRAINT fk_unit_photos_unit FOREIGN KEY (unit_id) REFERENCES UNITS (unit_id)
);
```

GCS path convention (consistent with existing ones in CLAUDE.md): `units/{unit_id}/{timestamp}_{filename}`

> [!IMPORTANT]
> This migration must NOT be run against production by me — the repo owner (who has TiDB Cloud access) reviews and applies it. I will also add the table to `database/schema.sql` for completeness.

#### [MODIFY] [Unit.model.js](file:///c:/Users/prave/Downloads/cloud-based-property-rental-management-system-with-tenant-analytics-rence%20(1)/cloud-based-property-rental-management-system-with-tenant-analytics-rence/backend/models/Unit.model.js)

- Add `findPhotos(unitId)` — returns all photos for a unit, sorted by `sort_order`
- Add `addPhoto({ unit_id, photo_url, is_cover, sort_order })` — inserts a UNIT_PHOTOS row
- Add `deletePhoto(photoId)` — removes a photo row
- Add `setCoverPhoto(unitId, photoId)` — sets `is_cover = 0` for all photos of the unit, then `is_cover = 1` for the specified photo
- Modify `findAvailable()` and `findById()` to LEFT JOIN UNIT_PHOTOS and include the cover photo URL in the result

#### [MODIFY] [unit.controller.js](file:///c:/Users/prave/Downloads/cloud-based-property-rental-management-system-with-tenant-analytics-rence%20(1)/cloud-based-property-rental-management-system-with-tenant-analytics-rence/backend/controllers/unit.controller.js)

- Add `uploadUnitPhotos(req, res)` — accepts multipart upload of 1+ photos, saves to GCS at `units/{unit_id}/{timestamp}_{filename}`, creates UNIT_PHOTOS rows. First photo auto-marked as cover if no cover exists.
- Add `deleteUnitPhoto(req, res)` — deletes a specific photo from GCS and DB
- Add `getUnitPhotos(req, res)` — returns all photos for a unit (public, no auth)
- Modify `listAvailableUnits` to include cover photo URL in each unit's response
- Add validation: a unit's status cannot be set to `available` unless it has at least 1 photo AND the baseline fields (unit_name, unit_type, floor_area_sqm, monthly_rent) are filled — enforced in `updateUnit` and `setUnitStatus`

#### [MODIFY] [unit.routes.js](file:///c:/Users/prave/Downloads/cloud-based-property-rental-management-system-with-tenant-analytics-rence%20(1)/cloud-based-property-rental-management-system-with-tenant-analytics-rence/backend/routes/unit.routes.js)

New routes:
- `GET /:id/photos` — public, returns photo list for a unit
- `POST /:id/photos` — manager only, multipart upload (multer)
- `DELETE /:id/photos/:photoId` — manager only

#### [MODIFY] [properties.html](file:///c:/Users/prave/Downloads/cloud-based-property-rental-management-system-with-tenant-analytics-rence%20(1)/cloud-based-property-rental-management-system-with-tenant-analytics-rence/frontend/manager/properties.html) (Fig 11)

- Add photo upload section to "Add Unit" and "Edit Unit" modals (drag-and-drop or file picker, multi-file)
- Show thumbnail gallery in the units table (small cover photo preview)
- Add a "Manage Photos" button/section in edit mode with ability to reorder, set cover, delete

#### [MODIFY] [properties-guest.html](file:///c:/Users/prave/Downloads/cloud-based-property-rental-management-system-with-tenant-analytics-rence%20(1)/cloud-based-property-rental-management-system-with-tenant-analytics-rence/frontend/properties-guest.html) (Guest browse)

- Show cover photo in each unit card (image at top of card)
- Add a photo carousel/lightbox when clicking a unit card to view all photos
- Fallback placeholder image when no photos are available

#### [MODIFY] [browse.html](file:///c:/Users/prave/Downloads/cloud-based-property-rental-management-system-with-tenant-analytics-rence%20(1)/cloud-based-property-rental-management-system-with-tenant-analytics-rence/frontend/tenant/browse.html) (Fig 19 — Tenant browse)

- Same photo enhancements as guest browse: cover photo on cards, carousel on click
- Consistent UI treatment with properties-guest.html

#### [MODIFY] [server.js](file:///c:/Users/prave/Downloads/cloud-based-property-rental-management-system-with-tenant-analytics-rence%20(1)/cloud-based-property-rental-management-system-with-tenant-analytics-rence/backend/server.js)

- Add `'storage.googleapis.com'` to `imgSrc` CSP if not already present (it is — confirmed ✓)
- Add a proxy endpoint for unit photos similar to the existing avatar proxy, OR use signed URLs — will use the proxy pattern to match existing codebase conventions

---

### REV-12 — Public vs. Private Inquiry Gap

Currently, guests can only browse units. There's no way for a guest to **inquire** about a unit without registering and submitting a full application. The MESSAGES table requires a `lease_id`, so it can't serve this purpose.

#### Approach Decision

> [!IMPORTANT]
> **Two options — I recommend Option A (new INQUIRIES table):**
>
> **Option A: New INQUIRIES table** — Lightweight, purpose-built. Clean separation between pre-lease guest inquiries and in-lease messaging. Doesn't pollute MESSAGES with nullable FKs.
>
> **Option B: Extend MESSAGES** — Make `lease_id` nullable, add `unit_id`. Reuses existing infrastructure but muddies the MESSAGES table's clean purpose (which is tenant-manager communication during a lease).
>
> I recommend Option A because it follows the existing schema design philosophy of purpose-specific tables and avoids introducing nullable FKs into a table that currently has clean referential integrity.

#### [NEW] [002_add_inquiries_table.sql](file:///c:/Users/prave/Downloads/cloud-based-property-rental-management-system-with-tenant-analytics-rence%20(1)/cloud-based-property-rental-management-system-with-tenant-analytics-rence/migrations/002_add_inquiries_table.sql)

```sql
CREATE TABLE IF NOT EXISTS INQUIRIES (
  inquiry_id    VARCHAR(36) NOT NULL,
  unit_id       VARCHAR(36) NOT NULL,
  guest_name    VARCHAR(100) NOT NULL,
  guest_email   VARCHAR(100) NOT NULL,
  guest_mobile  VARCHAR(20),
  message       TEXT NOT NULL,
  is_read       TINYINT(1) NOT NULL DEFAULT 0,
  manager_reply TEXT,
  replied_at    TIMESTAMP,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (inquiry_id),
  KEY idx_inquiries_unit (unit_id),
  KEY idx_inquiries_read (is_read),
  CONSTRAINT fk_inquiries_unit FOREIGN KEY (unit_id) REFERENCES UNITS (unit_id)
);
```

#### [NEW] [Inquiry.model.js](file:///c:/Users/prave/Downloads/cloud-based-property-rental-management-system-with-tenant-analytics-rence%20(1)/cloud-based-property-rental-management-system-with-tenant-analytics-rence/backend/models/Inquiry.model.js)

Query helpers: `create`, `findAll`, `findByUnit`, `findById`, `markRead`, `addReply`

#### [NEW] [inquiry.controller.js](file:///c:/Users/prave/Downloads/cloud-based-property-rental-management-system-with-tenant-analytics-rence%20(1)/cloud-based-property-rental-management-system-with-tenant-analytics-rence/backend/controllers/inquiry.controller.js)

- `POST /api/v1/inquiries` — **public (no auth)** — guest submits inquiry with name, email, mobile (optional), message, and unit_id
- `GET /api/v1/inquiries` — manager only — list all inquiries with filters (is_read, unit_id)
- `PATCH /api/v1/inquiries/:id` — manager only — mark read, add reply
- `GET /api/v1/inquiries/count` — manager only — unread inquiry count (for notification badge)

#### [NEW] [inquiry.routes.js](file:///c:/Users/prave/Downloads/cloud-based-property-rental-management-system-with-tenant-analytics-rence%20(1)/cloud-based-property-rental-management-system-with-tenant-analytics-rence/backend/routes/inquiry.routes.js)

Wire up the routes with auth/RBAC as described above.

#### [MODIFY] [server.js](file:///c:/Users/prave/Downloads/cloud-based-property-rental-management-system-with-tenant-analytics-rence%20(1)/cloud-based-property-rental-management-system-with-tenant-analytics-rence/backend/server.js)

Register the new inquiry routes: `app.use('/api/v1/inquiries', require('./routes/inquiry.routes'))`

#### [MODIFY] [properties-guest.html](file:///c:/Users/prave/Downloads/cloud-based-property-rental-management-system-with-tenant-analytics-rence%20(1)/cloud-based-property-rental-management-system-with-tenant-analytics-rence/frontend/properties-guest.html)

Add an "Inquire" button on each unit card that opens a lightweight modal with: name, email, mobile (optional), message. Submits to `POST /api/v1/inquiries` — no login required. Confirmation toast on success.

#### [MODIFY] [applications.html](file:///c:/Users/prave/Downloads/cloud-based-property-rental-management-system-with-tenant-analytics-rence%20(1)/cloud-based-property-rental-management-system-with-tenant-analytics-rence/frontend/manager/applications.html)

Add an "Inquiries" tab or section (a badge showing unread count) where the manager can see and respond to guest inquiries. This lives alongside applications since both are pre-lease interactions with potential tenants. Manager can reply inline (which could optionally be emailed to the guest via MailerSend).

---

### REV-13 — New Tenant Registrations Start as Temporary/Unverified

This is an **audit** task — the functionality mostly exists already. Here's what I found:

#### Audit Results

| Check | Status | Evidence |
|-------|--------|----------|
| `User.create()` sets `is_verified = 0` | ✅ **PASS** | [User.model.js:37](file:///c:/Users/prave/Downloads/cloud-based-property-rental-management-system-with-tenant-analytics-rence%20(1)/cloud-based-property-rental-management-system-with-tenant-analytics-rence/backend/models/User.model.js#L37) — hardcoded `is_verified` = `0` |
| Login blocks unverified tenants | ✅ **PASS** | [auth.controller.js:127-132](file:///c:/Users/prave/Downloads/cloud-based-property-rental-management-system-with-tenant-analytics-rence%20(1)/cloud-based-property-rental-management-system-with-tenant-analytics-rence/backend/controllers/auth.controller.js#L127-L132) — returns 403 "pending verification" for `tenant` role with `!user.is_verified` |
| RBAC middleware blocks unverified tenants from transactional features | ⚠️ **PARTIAL** | [rbac.middleware.js](file:///c:/Users/prave/Downloads/cloud-based-property-rental-management-system-with-tenant-analytics-rence%20(1)/cloud-based-property-rental-management-system-with-tenant-analytics-rence/backend/middleware/rbac.middleware.js) only checks `role`, not `is_verified`. However, since unverified tenants can't log in (auth.controller blocks it), they can't get a JWT token, so they effectively can't hit any protected routes. **The gate works, just at the login level, not at the middleware level.** |
| Tenant dashboard shows "pending verification" state | ⚠️ **MISSING** | [tenant/dashboard.html](file:///c:/Users/prave/Downloads/cloud-based-property-rental-management-system-with-tenant-analytics-rence%20(1)/cloud-based-property-rental-management-system-with-tenant-analytics-rence/frontend/tenant/dashboard.html) — No code handles this because unverified tenants can't log in. The register page shows a success message, but there's no post-registration "pending" state screen. |
| Manager can verify tenants | ✅ **PASS** | [application.controller.js:249-273](file:///c:/Users/prave/Downloads/cloud-based-property-rental-management-system-with-tenant-analytics-rence%20(1)/cloud-based-property-rental-management-system-with-tenant-analytics-rence/backend/controllers/application.controller.js#L249-L273) — `verifyTenant` endpoint exists, sends notification + email |

#### Conclusion

The core security logic is **correct** — unverified tenants cannot access the system. The gap is a **UX clarity issue**:

1. After registration, the tenant sees "Account created. You will be notified once verified" but gets no persistent reminder if they try to log in before being verified
2. The login error message *does* say "pending verification" — so this works ✅

#### Proposed Minimal Fixes

#### [MODIFY] [register.html](file:///c:/Users/prave/Downloads/cloud-based-property-rental-management-system-with-tenant-analytics-rence%20(1)/cloud-based-property-rental-management-system-with-tenant-analytics-rence/frontend/register.html)

- After successful registration, show a more prominent "pending verification" card/banner instead of just a text message, with clear instructions ("Your account is under review. You'll receive an email once approved by the Property Manager.")
- Add visual state: replace the form with a confirmation panel showing the steps

#### [MODIFY] [login.html](file:///c:/Users/prave/Downloads/cloud-based-property-rental-management-system-with-tenant-analytics-rence%20(1)/cloud-based-property-rental-management-system-with-tenant-analytics-rence/frontend/login.html)

- When login returns the 403 "pending verification" error, show a styled banner instead of just a red error text — make it clear that this is normal for new accounts, not an error

> [!NOTE]
> No schema change is needed for REV-13. The security logic is already implemented correctly at the login gate.

---

## Open Questions

> [!IMPORTANT]
> **REV-12: Should the manager's reply to a guest inquiry also be emailed to the guest?** The CLAUDE.md spec uses MailerSend for outbound emails. I plan to email the reply via MailerSend when the manager responds, but this is a product decision — let me know if in-app-only is preferred.

> [!IMPORTANT]
> **REV-10: Maximum number of photos per unit?** I plan to cap at 10 photos per unit to keep GCS usage reasonable. Let me know if a different limit is needed.

> [!IMPORTANT]
> **REV-10: Photo serving strategy.** The existing codebase uses a proxy endpoint for avatars (`GET /api/v1/auth/avatar/:userId`). I'll follow the same pattern for unit photos with `GET /api/v1/units/:id/photos/:photoId/file` — this avoids exposing GCS URLs and keeps everything behind the app's domain. Agree?

---

## Verification Plan

### Automated Tests
Since this project uses no test framework, verification will be manual:

```bash
# Start the dev server
npm run dev

# Test REV-10/11: Upload photos via manager properties page, verify they appear on browse pages
# Test REV-12: Submit inquiry as guest, verify manager can see and reply
# Test REV-13: Register new tenant, verify "pending" state messaging, try logging in while unverified
```

### Manual Verification
1. **REV-10/11**: Create a unit → attempt to set it as "available" without photos (should fail) → upload photos → set available → check guest browse and tenant browse pages show photos
2. **REV-12**: Open `properties-guest.html` without logging in → click "Inquire" on a unit → fill form → submit → log in as manager → check inquiries section in applications page
3. **REV-13**: Register a new tenant account → observe the "pending verification" confirmation panel → try logging in → observe the styled banner message → have manager verify → log in successfully
