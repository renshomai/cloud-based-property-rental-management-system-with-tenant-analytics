# Frontend Theme Changes

Date: 2026-06-01

Summary
- Converted the frontend to a green & white theme by updating global CSS variables and replacing hard-coded colors on key tenant and manager pages.

Files changed (kept)
- [frontend/assets/css/main.css](frontend/assets/css/main.css) — updated theme variables (`--prms-dark`, `--prms-light`, added `--prms-soft` and `--prms-muted`) and added global overrides for inline styles.
- [frontend/manager/analytics-dashboard.html](frontend/manager/analytics-dashboard.html) — replaced the inline analytics style block with a theme-driven stylesheet and added overrides to normalize inline colors.
- [frontend/tenant/dashboard.html](frontend/tenant/dashboard.html) — replaced hard-coded color values with theme CSS variables and updated pill/button styles.
- [frontend/tenant/lease.html](frontend/tenant/lease.html) — replaced hard-coded color values with theme CSS variables and updated status/btn styles.

Notes
- Backend changes (GCS client, routes) introduced earlier were reverted; only frontend changes are retained.
- If you want me to convert remaining inline style attributes across additional pages into classes, I can do that in a follow-up.
