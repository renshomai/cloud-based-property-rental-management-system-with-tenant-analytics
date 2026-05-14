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

"Wire up the PlanetScale connection in backend/config/db.js using DATABASE_URL from .env."

"Build the RBAC middleware in backend/middleware/rbac.middleware.js following the roles in CLAUDE.md."

"Add the analytics engine to backend/utils/analyticsEngine.js using the DSS formula in CLAUDE.md."
```

---

## Ground Rules for AI-Assisted Development

1. **Always pull before you start** — `git pull origin dev` before opening any file.
2. **Work on your own feature branch** — never commit directly to `main`. Branch off `dev`.
3. **Follow the phase build order in CLAUDE.md** — phases depend on each other. Do not skip ahead.
4. **Never commit `.env`** — it contains real credentials. Only `.env.example` is safe to commit.
5. **Never commit service account JSON files** (Firebase, GCS) — already in `.gitignore`.
6. **Scores are never set manually** — the analytics engine computes them. Reject any code that sets `composite_score` directly.
7. **Tenants cannot see their own score** — strict RBAC rule. Do not expose the score field to the tenant role anywhere.
8. **Verified records are locked** — signed leases and confirmed payments cannot be modified. Enforce this in the backend.
9. **All IDs are UUID v4** — never use auto-increment integers for primary keys.
10. **Parameterized queries only** — no raw SQL string concatenation. Ever.

---

> For the current implementation progress, see [`docs/PROGRESS.md`](PROGRESS.md).
