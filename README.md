# Instill · Alight Pilot Experience Survey

A feedback survey and private analytics dashboard for the Instill pilot at Alight.
**Storage: Google Sheets only. Backend: Google Apps Script.** No other database.

- **Public form** (`/`): multi-step survey: a required "Your details" step (name, work email, country dropdown), then all 14 approved questions, with validation, a progress bar, saved answers when you go back, and one response per email.
- **Admin** (`/admin/login`): Overview, Responses (search, date and question filters, sorting, pagination, detail drawer, CSV export), Response Summary (per-question charts, # / %, trends), Form Performance (views/starts/submissions, completion and drop-off, devices, duration) and Settings.

➡️ **Setup and deployment: see [DEPLOYMENT.md](DEPLOYMENT.md).**

## Structure

```
apps-script/      Code.gs + appsscript.json — paste into Extensions → Apps Script on the sheet
frontend/         React 18 + TypeScript + Vite + Recharts (static site)
  src/survey/     the 14 questions (identical copy of the backend's list; verified by a script)
  src/lib/        API client (retries), auth/session, tracking, formatting
  src/components/ UI kit, filters, charts
  src/pages/      SurveyPage + admin pages
dev-backend/      Local emulator: runs the real Code.gs in Node with in-memory Google services
scripts/          check-questions.mjs — frontend/backend question parity check
tests/            Playwright end-to-end, responsive and API-security tests
```

## Run locally

```bash
cd frontend && npm install
npm run dev:backend   # Apps Script emulator on :8787 (admin@example.com / instill-dev-password)
npm run dev           # http://localhost:5173
```

## Tests

With both dev servers running (`pip install playwright` and a Chrome or Chromium install are needed):

```bash
python3 tests/e2e_public.py      # 52 checks: wording vs the .docx, validation, back-nav, submit, dedupe
python3 tests/seed_dev.py        # synthetic history in the LOCAL EMULATOR only
python3 tests/e2e_admin.py       # 33 checks: auth, protected routes, table, filters, CSV, charts, settings, logout
python3 tests/e2e_responsive.py  # 16 checks: mobile and tablet layouts
python3 tests/api_security.py    # 19 checks: token enforcement, tampering, lockout, revocation
node scripts/check-questions.mjs # frontend == backend questions and country list
```
