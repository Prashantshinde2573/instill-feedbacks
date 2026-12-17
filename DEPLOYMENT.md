# Deployment guide — Instill · Alight Pilot Experience Survey

Google Sheets is the only data store. Google Apps Script is the backend API. The React frontend is a static site you can host anywhere (Vercel or Netlify recommended).

```
Respondent / Admin browser ──HTTPS (text/plain JSON)──▶ Apps Script Web App (/exec) ──▶ Google Sheet (private)
                                                         └─ Script Properties: admin hash, token secret
```

Plan on about 20 minutes. Every step that needs you to click something in Google is spelled out below.

---

## 1. Prepare the Google Spreadsheet

You already have **"Instill AI Feedbacks"**:
`https://docs.google.com/spreadsheets/d/1_PjDvluX8r-tXpUbdDw3aiZKnQ1ZaxLFWhiKY0cCUJM`

> **⚠️ Make it private first.** It is currently shared as *"Anyone with the link — Editor"*, so anyone with the URL can read or change every response.
> Open the sheet → **Share** → under *General access* choose **Restricted** → **Done**.
> The app never needs the sheet to be shared: the Apps Script runs as you and reads the sheet with your permission.

To use a different spreadsheet, create a blank Google Sheet and follow the same steps.

## 2. Create the Apps Script project (bound to the sheet)

1. In the spreadsheet: **Extensions → Apps Script**. A new script project opens. Its "container" is this sheet.
2. Rename the project (top-left), e.g. `Instill Survey API`.
3. Delete everything in `Code.gs` and paste the full contents of **`apps-script/Code.gs`** from this repo.
4. Show the manifest: **Project Settings** (gear icon) → tick **"Show 'appsscript.json' manifest file in editor"**. Back in **Editor**, open `appsscript.json` and replace it with **`apps-script/appsscript.json`**.
   - `timeZone` is `Asia/Kolkata`. All dates in the sheet and dashboard use it. Change it if the survey should report in another timezone.
   - The only OAuth scope is `spreadsheets.currentonly`. The script can access **only this spreadsheet**.
5. Click **Save** (💾).

## 3. Initialize the tabs

1. In the editor's function dropdown choose **`initializeSpreadsheet`** → **Run**.
2. Google asks for authorization (first run only):
   **Review permissions** → pick your account → you'll see *"Google hasn't verified this app"* (expected, because this is your own private script) → **Advanced** → **Go to Instill Survey API (unsafe)** → **Allow**.
3. The execution log shows `Spreadsheet initialized. Created tabs: …`. The sheet now has:

| Tab | Purpose |
|---|---|
| **Survey Responses** | One row per submission: Response ID, Submission Date, Submission Time, Completion Duration (sec), Q1–Q14, Respondent Name, Respondent Email, Respondent Country |
| **Analytics Events** | Event ID, Event Type (`FORM_VIEW`/`FORM_START`/`FORM_SUBMIT`/`FORM_ABANDON`), Timestamp (UTC ISO), Session ID, Device Type, Response ID, Additional Metadata |
| **Survey Settings** | Survey Title, Survey Description, Survey Status, Public Survey Link, Email Notifications, Notification Emails, Thank-you Email, Thank-you Email Subject, Thank-you Email Message |
| **Admin Configuration** | Non-sensitive info only (schema version, timezone, display name). **No passwords.** |

Running `initializeSpreadsheet` again is safe. It never deletes data.

**Formats:** Q3 is stored as a JSON array, e.g. `["Meeting effectiveness","Other"]`. Durations are whole seconds. All cells are plain text, so Sheets never reformats answers or dates. User text that starts with `= + - @` is stored literally and can't execute as a formula.

## 4. Configure the admin account (Script Properties)

Credentials live only in **Script Properties**. They are never stored in the sheet, the frontend or Git.

1. **Project Settings** (gear) → scroll to **Script Properties** → **Add script property**:

| Property | Value |
|---|---|
| `ADMIN_EMAIL` | the admin's login email, e.g. `prashant.fistbump@gmail.com` |
| `ADMIN_PASSWORD` | a **temporary** strong password (12+ characters) |

2. **Save script properties**.
3. Back in **Editor**, choose **`setupAdmin`** → **Run**.
   It hashes the password (salted, iterated HMAC-SHA256), stores `ADMIN_PASSWORD_HASH`, **deletes the plain-text `ADMIN_PASSWORD`**, generates a random `TOKEN_SECRET`, and bumps `TOKEN_VERSION`.
4. Refresh Project Settings and confirm `ADMIN_PASSWORD` is **gone** and these exist: `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH`, `TOKEN_SECRET`, `TOKEN_VERSION`.

**Change the password later:** add `ADMIN_PASSWORD` again with the new value → run `setupAdmin`. This also signs out every existing session.
**Sign out everywhere** (e.g. lost laptop): run `revokeAllAdminSessions`.
**Locked out after 5 wrong passwords:** wait 15 minutes.

## 5. Deploy the Web App

1. **Deploy → New deployment** → gear icon → **Web app**.
2. Description: `v1`. **Execute as: Me**. **Who has access: Anyone**.
3. **Deploy**, then authorize if asked. Copy the **Web app URL**. It ends in `/exec`.
4. Sanity check: open that URL in a browser. You should see
   `{"ok":true,"data":{"service":"instill-alight-survey-api","schemaVersion":"1"}}`

**Why "Anyone" is safe here:** the web app has to be reachable by anonymous respondents. Protection is enforced *inside* the script:
- Public callers can only call `public.config`, `public.submit` (validated against the 14 approved questions), `public.track` (view/start/abandon only, deduplicated) and `admin.login`.
- Every admin action needs a token signed with `TOKEN_SECRET`. The backend checks the signature, expiry, version and revocation on **every** request.
- The spreadsheet itself stays private. Its ID never appears in the frontend.

**After you edit Code.gs later** (or paste a newer version from this repo): run `initializeSpreadsheet` again if the column headers changed, then **Deploy → Manage deployments** → pencil icon → *Version: New version* → **Deploy**. The `/exec` URL stays the same. (Saving alone does not update a live deployment.)

## 5b. Email notifications (optional)

Admins can get an e-mail for every new response.

1. Paste the latest `apps-script/Code.gs` (and `appsscript.json` if the manifest is shown). The manifest now includes the `script.send_mail` scope.
2. In the editor run **`initializeSpreadsheet`** once and approve the new permission (**"Send email as you"**). Saving the code does not ask for this permission.
3. **Deploy → Manage deployments → ✏️ → New version → Deploy.**
4. In the dashboard: **Settings → Email notifications** → turn it on → enter the recipient addresses (comma-separated, up to 10) → **Save** → **Send test email**.
5. Set **Settings → Custom public link** to your live site URL so the e-mail's "View in dashboard" button links to `/admin/responses`.

**Thank-you e-mail to respondents:** in **Settings → Thank-you email**, turn it on, edit the subject and message (`{name}` inserts the respondent's first name), **Save**, then **Send preview to me**. Every respondent then gets this e-mail automatically at the address they entered.

E-mails are sent from the Google account that deployed the script. The daily limit is about 100 recipients for a free Gmail account and about 1,500 for a Google Workspace account. If sending fails (for example when the quota is used up), the response is still saved, so a submission never fails because of e-mail.

## 6. Configure the frontend

```bash
cd frontend
npm install
cp .env.example .env
# edit .env:
VITE_API_URL=https://script.google.com/macros/s/XXXXXXXX/exec
npm run build        # outputs frontend/dist
```

`VITE_API_URL` is public (it's in the browser bundle by design). It is **not a secret**: it's the same URL every respondent's browser calls. No credentials go in `.env`.

### Local development (no Google needed)

```bash
cd frontend
npm install
npm run dev:backend     # terminal 1 — runs the real Code.gs in a local emulator on :8787
npm run dev             # terminal 2 — http://localhost:5173  (proxies /api to the emulator)
```
Local admin: `admin@example.com` / `instill-dev-password` (override with `DEV_ADMIN_EMAIL` / `DEV_ADMIN_PASSWORD`). Emulator data is kept in `dev-backend/.data/` (git-ignored). Delete that folder to reset.

## 7. Deploy the frontend

**Vercel**
1. Push this repo to GitHub, then Vercel → **Add New Project** → import the repo.
2. **Root Directory:** `frontend`. Framework preset: **Vite** (build `npm run build`, output `dist`).
3. **Environment Variables:** `VITE_API_URL` = your `/exec` URL.
4. Deploy. `frontend/vercel.json` already rewrites all routes (e.g. `/admin/login`) to the app and sets security headers.

**Netlify**
Base directory `frontend`, build command `npm run build`, publish directory `frontend/dist`, env var `VITE_API_URL`. `public/_redirects` handles SPA routes.

**Routes**
- Public survey: `https://<your-domain>/`
- Admin login: `https://<your-domain>/admin/login`
- Dashboard: `/admin`, `/admin/responses`, `/admin/summary`, `/admin/performance`, `/admin/settings`

After deploying, sign in → **Settings** → check the **Public survey link** (or set a custom one) → **Save**.

## 8. Test a public submission

1. Open the public URL in a private/incognito window.
2. The **Analytics Events** tab gets one `FORM_VIEW` row. Refreshing the page does **not** add another (one per browser session per 30 minutes).
3. Answer Q1: one `FORM_START` row appears.
4. Complete and submit: one row in **Survey Responses** plus one `FORM_SUBMIT` event with the same Response ID. Double-clicking Submit still creates exactly one row.
5. Reopening the form in the same browser shows "You've already responded".

## 9. Verify the dashboard

1. Go to `/admin/login` and sign in with `ADMIN_EMAIL` and the password you set.
2. **Overview / Form Performance:** views, starts and submissions match the counts of each event type in **Analytics Events**.
3. **Responses:** the count matches the rows in **Survey Responses**. Open a row to see all 14 answers. Export the CSV.
4. **Response Summary:** each question shows "X out of Y people answered". Blank optional answers are not counted.
5. Submit another response, then click **Refresh** in the top bar. Numbers update.
6. **Logout**, then try `/admin`. You are redirected to the login page.

---

## Reference

### Metric definitions
| Metric | Definition |
|---|---|
| Views | `FORM_VIEW` events: one per browser session per 30-minute window (enforced client- and server-side) |
| Starts | `FORM_START`: first time a respondent selects or types an answer (once per session) |
| Submissions | `FORM_SUBMIT`: written by the server only after the response row is saved |
| Completion rate | Submissions ÷ Starts × 100 |
| Drop-off rate | (Starts − Submissions) ÷ Starts × 100 |
| Time to complete | Server time of `FORM_START` → server time of successful submit (falls back to the browser's measurement if the start event wasn't recorded) |
| Abandon signals | Best-effort `FORM_ABANDON` sent via `sendBeacon` when a started, unsubmitted page closes. Browsers don't guarantee delivery, so drop-off rate is **not** based on it. |
| Question % | Count ÷ respondents who answered **that** question. Unanswered/blank answers are excluded. For Q3, each option is a share of respondents (totals can exceed 100%). "Selections" is shown separately. |

### Security model
- Passwords: salted + 2,000-round HMAC-SHA256 hash in Script Properties. The plain password is deleted after setup.
- Sessions: HMAC-signed tokens (12 h, or 7 days with "Keep me signed in"). They are validated server-side on every admin call, and logout revokes them server-side.
- Brute force: 5 failed logins → 15-minute lock for that email.
- Token storage: `sessionStorage` by default, `localStorage` only when "Keep me signed in" is ticked. Apps Script can't set cross-site cookies, so browser storage is the standard pattern here. React escapes all rendered text, and the app uses no `dangerouslySetInnerHTML`.
- CORS: requests use `Content-Type: text/plain` (a "simple" request with no preflight), which Apps Script supports. Tokens travel in the POST body, never in URLs.
- CSV export neutralises formula injection (`=`, `+`, `-`, `@` prefixes).
- Respondent details: every respondent must give their full name, work email and country (from a fixed list) on the first step. These are visible only to the admin (dashboard + CSV).

### Duplicate-submission prevention
- **One response per email address** (case-insensitive), checked on the server under a lock. A second submission with the same email gets the message "already submitted".
- Each form session also sends an idempotency key, so retries or double-clicks return the original Response ID instead of creating a new row.
- After a successful submit, the browser shows "already responded" on return visits.

### Performance and quotas
- Each submission is one batched `setValues` per tab, guarded by `LockService` so concurrent writes never overwrite each other.
- Dashboard reads load each tab with **one** range read, cached for 90 s in `CacheService`. The cache is invalidated on every write, so new data shows up right away. The browser also caches admin responses for 30 s. **Refresh** bypasses both.
- Filtering, sorting and pagination run server-side, so the browser receives only one page of rows.
- Apps Script consumer limits (around 30 simultaneous executions, 6 min per execution) are far above what a pilot survey needs. If you outgrow ~20k responses, archive old rows to another tab.

### Troubleshooting
| Symptom | Fix |
|---|---|
| Form says "We couldn't load the survey" | `VITE_API_URL` is wrong, or the deployment's access isn't **Anyone**. Open the `/exec` URL directly to check. |
| "Sheet … is missing" | Run `initializeSpreadsheet` |
| "Admin account is not configured" | Complete step 4 and run `setupAdmin` |
| Code changes don't take effect | Deploy a **New version** (step 5) |
| Dates look an hour off | Set `timeZone` in `appsscript.json`, then redeploy |
