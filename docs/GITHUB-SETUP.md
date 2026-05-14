# GitHub Repository Setup Guide

**Property Rental Management System — PropRMS**
For: Del Rosario (Team Lead)

This guide walks you through creating a GitHub repository under your own brand/organization,
connecting this local project to it, and sharing it with your teammates.
Choose either the **Terminal (Git CLI)** or **GitHub Desktop** path — both lead to the same result.

---

## Step 1 — Create Your GitHub Organization (Your Brand)

An **organization** acts as a shared brand account that all three of you contribute under.
Repositories created under an organization are not tied to any single personal account.

1. Sign in to [github.com](https://github.com) with your personal account
2. Click your **profile picture** (top-right) → **Your organizations** → **New organization**
3. Select the **Free** plan
4. Choose an organization name — this becomes part of every repo URL:
   - Example: `mapua-prms`, `thesis-itsgroup`, or your team name
   - Keep it short, lowercase, no spaces (hyphens are fine)
5. Enter your email and complete setup
6. Invite your teammates (Sampoleo, Mirchandani) by their GitHub usernames — they will receive an email to join

> **Alternative:** Skip the organization and just use your personal account. Teammates still get access via Collaborator settings. The repo URL will be `github.com/your-username/property-rental-management-system`.

---

## Step 2 — Create the Repository

1. Go to your organization page (or personal dashboard)
2. Click **New** or **New repository**
3. Fill in the fields:

   | Field | Value |
   |-------|-------|
   | Repository name | `cloud-based-property-rental-management-system-with-tenant-analytics` |
   | Description | `A thesis study system developed at Mapúa University Makati by Jhun Lawrence D. Del Rosario, Jose Carlos B. Sampoleo, and Praveen Mirchandani for client Sir Alvin Del Mundo. A full production web application for cloud-based property rental management with tenant analytics.` |
   | Visibility | **Private** (recommended — keep thesis work private until defended) |
   | Initialize with README | **No** — we already have one locally |
   | Add .gitignore | **No** — we already have one locally |
   | Add license | **No** |

   > GitHub repository names cannot contain spaces — the full thesis title is written in kebab-case above. The display name shown on the repository page will still read clearly.

4. Click **Create repository**
5. GitHub shows you the repository page with setup instructions — **copy the remote URL**
   - HTTPS format: `https://github.com/YOUR-ORG/cloud-based-property-rental-management-system-with-tenant-analytics.git`

---

## Step 3A — Connect via Terminal (Git CLI)

Open your terminal and navigate to the project folder:

```bash
cd /Users/rensho/property-rental-management-system
```

Run these commands **one at a time**:

```bash
# 1. Initialize git in the project
git init

# 2. Check what files will be committed (review before adding)
git status

# 3. Stage all files
git add .

# 4. Create the first commit
git commit -m "Initial commit — frontend scaffolds, CLAUDE.md, build order documented"

# 5. Rename the default branch to 'main'
git branch -M main

# 6. Connect to your GitHub repository (replace URL with yours)
git remote add origin https://github.com/YOUR-ORG/cloud-based-property-rental-management-system-with-tenant-analytics.git

# 7. Push to GitHub
git push -u origin main
```

After the push, refresh your GitHub repository page — all files should be there.

---

## Step 3B — Connect via GitHub Desktop

If you prefer a visual interface over the terminal:

### Install GitHub Desktop
Download from [desktop.github.com](https://desktop.github.com) and sign in with your GitHub account.

### Add the Existing Project

1. Open **GitHub Desktop**
2. Go to **File** → **Add Local Repository**
3. Click **Choose...** and navigate to `/Users/rensho/property-rental-management-system`
4. If GitHub Desktop says "This directory does not appear to be a Git repository," click **create a repository here** instead
5. Fill in:
   - **Name:** `property-rental-management-system`
   - **Description:** `Cloud-Based Property Rental Management System with Tenant Analytics`
   - **Local path:** should already show the correct folder
   - **Git ignore:** None (we have our own)
   - **License:** None
6. Click **Create Repository**

### Publish to GitHub

1. In GitHub Desktop, click **Publish repository** (top bar)
2. Set **Name** to `property-rental-management-system`
3. Uncheck **Keep this code private** if you want it public, or leave it checked for private
4. Under **Organization**, select your organization name (or keep as your personal account)
5. Click **Publish Repository**

Your code is now on GitHub.

---

## Step 4 — Add Teammates as Collaborators

### If using an Organization:
1. Go to your organization on GitHub → **Teams** or directly to the repository
2. Repository → **Settings** → **Collaborators and teams** → **Add people**
3. Search by GitHub username and add each teammate
4. Set role to **Write** (can push and pull)

### If using a Personal Account:
1. Go to the repository on GitHub
2. **Settings** → **Collaborators** → **Add people**
3. Search by GitHub username
4. They will receive an email invitation to accept

---

## Step 5 — Branching Strategy

To avoid overwriting each other's work, use this branch structure:

```
main          ← production-ready code only (merge here when a phase is fully working)
dev           ← integration branch (merge your feature branches here first)
feat/phase-1-auth
feat/phase-2-units
feat/phase-3-applications
feat/phase-4-leases
feat/phase-5-payments
feat/phase-6-analytics
feat/phase-7-maintenance
feat/phase-8-notifications
feat/phase-9-dashboard
```

### Creating a Feature Branch (Terminal)

```bash
# Make sure you're on dev and it's up to date
git checkout dev
git pull origin dev

# Create and switch to your feature branch
git checkout -b feat/phase-1-auth
```

### Creating a Feature Branch (GitHub Desktop)

1. Click the **Current Branch** dropdown at the top
2. Click **New Branch**
3. Name it `feat/phase-1-auth` (or whichever phase)
4. Make sure it's based on `dev`
5. Click **Create Branch**

### Daily Workflow

```
1. Pull latest from dev
2. Work on your feature branch
3. Commit regularly with clear messages
4. When done — open a Pull Request from your branch → dev
5. Team lead reviews and merges
6. Delete the feature branch after merge
```

---

## Step 6 — Create the dev Branch

After the initial push, create the `dev` branch:

**Terminal:**
```bash
git checkout -b dev
git push -u origin dev
```

**GitHub Desktop:**
1. Current Branch dropdown → **New Branch** → name it `dev` → **Create Branch**
2. Click **Publish branch**

Set `dev` as the **default branch** on GitHub:
- Repository → **Settings** → **Branches** → change **Default branch** to `dev`

---

## Important Reminders

- **Never push `.env`** — it contains real API keys and database credentials. It is in `.gitignore` and will not be tracked by git.
- **Never push service account JSON files** (Firebase, GCS) — also in `.gitignore`.
- **The first time a teammate clones the repo**, they must create their own `.env` file by copying `.env.example` and filling in the credentials separately.
- **`.env.example` is safe to commit** — it contains only variable names, no real values.

### How Teammates Clone the Project

```bash
# Terminal
git clone https://github.com/YOUR-ORG/cloud-based-property-rental-management-system-with-tenant-analytics.git
cd property-rental-management-system

# Copy the env template and fill in credentials
cp .env.example .env
```

**GitHub Desktop:** File → **Clone Repository** → paste the repo URL → choose local path → Clone.
