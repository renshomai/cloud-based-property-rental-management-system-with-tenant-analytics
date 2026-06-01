# Changelog

## [2026-05-30] — UI Overhaul & Fixes (Branch: praveen)

### frontend/assets/js/layout.js

1. **Disabled then re-enabled login requirement**
   - Temporarily commented out `requireRole()` for development
   - Restored auth checks once `.env` was working

2. **Sidebar redesign — Manager**
   - Replaced Bootstrap Icons with emoji icons (📋, 🏢, 👥, 📄, 💳, 🔧)
   - Added logo image (`/assets/img/logo.png`) in sidebar brand
   - Added "MANAGER" section label
   - Removed "Analytics" link (tenant-analytics.html needs `?id=` param)

3. **Sidebar redesign — Tenant**
   - Converted from top navbar to sidebar layout
   - Replaced Bootstrap Icons with emojis (🏠, 🔍, 📄, 💳, 🔧)
   - Added "TENANT" section label

4. **Fixed logo path**
   - Changed `/frontend/assets/img/logo.png` → `/assets/img/logo.png`

5. **Notification click navigation**
   - Added `data-type` attribute to notification items
   - Clicking a notification now routes to the relevant page:
     - `system_alert` → `/manager/tenants.html`
     - `payment_reminder` → `/manager/payments.html`
     - `lease_activation` → `/manager/leases.html`
     - `maintenance_update` → `/manager/maintenance.html`
     - `application_status` → `/manager/applications.html`

---

### frontend/assets/css/main.css

6. **Sidebar theme: dark → light mint**
   - Background: `#2C3E50` → `#e8f6f0`
   - Text: white → `#2C3E50`
   - Active link: solid green → green text with subtle tint
   - Added `.sidebar-section-label`, `.sidebar-logo`, `.nav-emoji`, `.sidebar-signout`

---

### frontend/manager/analytics-dashboard.html

7. **CSS updated to match light sidebar theme**
   - Page background: `#f0faf5`
   - Card borders: `#d4ede3`, border-radius: 12px
   - Green box-shadows, hover effects on stat cards
   - Table headers: `#e8f6f0` background
   - Buttons use `--prms-primary` green

8. **Fixed null crash in `classBadge()`**
   - Added null guard — returns "N/A" badge when classification is null

9. **Made tenant names bold in both tables**

10. **Unified maintenance table font size with composite scores table**

---

### frontend/manager/tenants.html

11. **Fixed Verify modal layout**
    - Changed `modal-sm` → default size
    - Buttons now fit in one row

12. **Vertically centered metric boxes in profile modal**

---

### frontend/manager/properties.html

13. **Moved "Click a property card" hint to top**
    - Stays visible even when a property is selected

14. **Fixed property card click handling**
    - Added null check for `event` in `selectProperty()`
    - Added z-index rules for dropdown menus

---

### Summary of modified files

| # | File | Changes |
|---|------|---------|
| 1 | `frontend/assets/js/layout.js` | Sidebar redesign, auth, notifications |
| 2 | `frontend/assets/css/main.css` | Sidebar CSS (dark → light) |
| 3 | `frontend/manager/analytics-dashboard.html` | Theme CSS, bug fix, table styling |
| 4 | `frontend/manager/tenants.html` | Modal fix, metric centering |
| 5 | `frontend/manager/properties.html` | Hint position, click fix |
| 6 | `CHANGELOG.md` | This file |
