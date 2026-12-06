# Deploying FCRDEMCO

This repository has two apps in two folders:

| Folder    | What it is                          | Where it runs (suggested) |
| --------- | ----------------------------------- | ------------------------- |
| `Client/` | The website (React + Vite)          | Netlify (or Vercel)       |
| `Server/` | The API (Express + MongoDB)         | Vercel                    |

Neither host deploys from this repository automatically. You build the client
yourself and upload the `dist` folder, and you deploy the server from the `Server`
folder. That means **merging to `main` never changes a live site by itself.**

---

## 0. Read this first

The old site (`fcr-draft.netlify.app`, server `demco-fcr-server.vercel.app`) has
**no login**. The new app **needs a login** for projects. They are not compatible,
so deploy the new app as **new projects with new URLs** and leave the old ones
running until the new one is tested.

> **Shared database warning.** If the old and the new server use the same MongoDB
> database, the old server (which has no login check) can show every project,
> including projects created by new users. Once the new site is live, **switch the
> old server off**, or point the new server at a separate database.

> **Use a separate database while testing.** Anything you do on a local copy that
> points at the live database (test feedback, test projects, activity log entries)
> lands in the live data.

---

## 1. Accounts you need

- **MongoDB Atlas** – the database
- **Firebase** – sign-in (project already exists)
- **Vercel** – the server
- **Netlify** – the website

---

## 2. Firebase

Open the [Firebase console](https://console.firebase.google.com) for your project.

1. **Authentication → Sign-in method**: turn on **Email/Password** and **Google**.
2. **Authentication → Settings → Authorized domains**: add the domain of the new
   website (for example `fcr-new.netlify.app`). Sign-in fails on domains that are
   not listed.
3. **Project settings → Your apps → Web app**: copy the config values
   (`apiKey`, `authDomain`, `projectId`, …). You need them in step 4.
4. **Password reset emails (so the link opens your own site):**
   **Authentication → Templates → Password reset → pencil icon → Customize action URL**
   and set it to `https://<your-website-domain>/auth/action`.
   Do the same for **Email address verification**.
   The page at `/auth/action` handles the reset form. If the console shows an error
   while saving, check that the domain is in *Authorized domains* first.

---

## 3. Server (Vercel)

### 3.1 Database access

In MongoDB Atlas: **Network Access → Add IP Address → Allow access from anywhere
(`0.0.0.0/0`)**. Vercel does not have a fixed IP, so this is needed.

### 3.2 Create the project

1. Vercel dashboard → **Add New → Project**. Pick a **new** project; do not reuse
   `demco-fcr-server`.
2. If you import from GitHub, set **Root Directory** to `Server`.
   Or deploy from your computer:

   ```powershell
   cd Server
   npx vercel --prod
   ```
3. `Server/vercel.json` is already there; it sends every request to `server.js`.

### 3.3 Environment variables

Set these in **Vercel → Project → Settings → Environment Variables**
(production), then redeploy.

| Variable               | Required | Value                                                                         |
| ---------------------- | :------: | ----------------------------------------------------------------------------- |
| `MONGODB_URI`          | yes      | Atlas connection string                                                       |
| `FIREBASE_PROJECT_ID`  | yes      | Same project id as the website's `VITE_FIREBASE_PROJECT_ID`                   |
| `CORS_ORIGINS`         | yes      | The website's address, e.g. `https://fcr-new.netlify.app` (comma-separate more) |
| `ADMIN_EMAILS`         | yes      | Emails that may open `/admin`, e.g. `you@example.com`                         |
| `NODE_ENV`             | yes      | `production` (Vercel normally sets this itself)                               |
| `BKASH_NUMBER`, `BKASH_ACCOUNT_TYPE`, `PRO_YEARLY_PRICE_BDT` | no | Only a starting point. Real payment methods and plan prices are set in `/admin`. |
| `ADMIN_MAX_SESSION_HOURS` | no | Admins must have signed in within this many hours (default `24`, `0` = off). See section 9. |
| `ADMIN_REQUIRE_MFA`    | no       | `true` also asks admins for 2-step verification (turn it on in Firebase first). See section 9. |

Do **not** set `DEV_AUTH_BYPASS`. It skips login and must never be on in production.

### 3.4 Check it works

Open `https://<your-server>.vercel.app/api/health`. You should see
`"mongodb": "Connected"`. If it says `Disconnected`, check `MONGODB_URI` and the
Atlas network access.

---

## 4. Website (Netlify)

### 4.1 Set the build values

Create or edit `Client/.env` (this file is not committed). The values are baked
into the build, so set them **before** you build.

```env
VITE_API_BASE_URL=https://<your-server>.vercel.app/api
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
VITE_DEV_AUTH_BYPASS=false
```

`VITE_API_BASE_URL` must end with `/api` and must point to the **new** server.

### 4.2 Build

```powershell
cd Client
npm install
npm run build
```

This creates `Client/dist`.

### 4.3 Upload

Netlify → **Add new site → Deploy manually** → drag the `dist` folder in.
Use a **new site**; uploading to the old site replaces it.

The `dist` folder contains a `_redirects` file, so refreshing a page such as
`/settings` or opening a reset-password link works. If you use Vercel for the
website instead, `Client/vercel.json` does the same job.

---

## 5. Test before you tell anyone

- [ ] Server `/api/health` says `Connected`
- [ ] Website opens, and a refresh on `/settings` does not show "Not found"
- [ ] Sign up with email, then log in
- [ ] Log in with Google
- [ ] "Forgot password" email arrives, the link opens **your** site, and the new password works
- [ ] A project can be created, a box copied, and the project reopened
- [ ] An email listed in `ADMIN_EMAILS` can open `/admin`
- [ ] Feedback button sends a message and it shows in **Admin → Feedback**
- [ ] A normal user cannot open `/admin`
- [ ] An admin whose email is **not verified** is told to verify it (Settings → Security)
- [ ] `npm run backup` (in `Server`) makes a folder under `Server/backups`

---

## 6. Going live

1. Sign in as an admin → **Admin → Old projects**. The projects saved by the old
   site have no owner, so nobody can see them yet. Give each one to its user.
2. In **Admin → Plans / Payments**, set the real prices and payment methods
   (bKash, Nagad, …). Users pay by sending a transaction ID; you approve it in
   **Admin → Payments**.
3. Tell users the new address. Switch the old server off (see the warning in
   section 0).

---

## 7. Updating later

- **Website:** edit, `npm run build` in `Client`, upload the new `dist`.
- **Server:** `cd Server`, then `npx vercel --prod` (or push, if the project is
  connected to GitHub with Root Directory `Server`).

---

## 8. Troubleshooting

| Problem | Likely cause and fix |
| ------- | -------------------- |
| Browser says *CORS* error, or the API answers 403 | The website's address is missing from `CORS_ORIGINS` on the server. Add it (exact address, no trailing slash) and redeploy. |
| Everything answers 401 | The server cannot verify the login. Check `FIREBASE_PROJECT_ID` matches the website's Firebase project. |
| Google or email sign-in fails with *unauthorized domain* | Add the website domain in Firebase → Authentication → Settings → Authorized domains. |
| The site calls `localhost:5000` | `VITE_API_BASE_URL` was not set when you built. Set it, then build again and re-upload. |
| Refreshing a page gives 404 | The `_redirects` file is missing from the upload. Rebuild and upload the whole `dist` folder. |
| Reset email still opens a `firebaseapp.com` page | The action URL in Firebase → Authentication → Templates was not saved (see step 2.4). |
| `/admin` says "Admins only" | Your email is not in `ADMIN_EMAILS`, or it was changed and the server was not redeployed. |
| Health check says `Disconnected` | Wrong `MONGODB_URI`, or Atlas network access does not allow Vercel. |
| *Too many requests* | The server limits each visitor's requests; wait a few minutes. The limit is set in `Server/server.js`. |

---

## 9. Safety, backups and errors

### Backups
MongoDB Atlas' **free tier has no automatic backups**, so make your own.

```powershell
cd Server
npm run backup                 # saves everything to Server/backups/<date-time>/
npm run backup -- --keep=14    # same, and removes all but the newest 14 copies
```

- Run it at least once a week, and before any big change. Copy the folder somewhere
  that is **not** this computer (Google Drive, an external disk).
- The files contain everyone's data. Treat them like passwords. `Server/backups/` is
  git-ignored.
- To see what a restore would do (changes nothing):
  `npm run restore -- backups/<folder>`
  To really restore: add `--yes`. Add `--only=users,fcrprojects` for some collections only,
  and `--drop` to empty each collection first. Restore writes to the database in
  `MONGODB_URI`, so check which one that is first.
- Paid Atlas tiers (M10 and up) have built-in backups; use those if you upgrade.

### Errors
Server failures (5xx answers) and browser crashes are collected in
**Admin → Activity → Errors**. The same error is shown once with a count and kept for
30 days. A red number on the Activity tab means something failed in the last 24 hours.
This is a simple built-in log; a service such as Sentry can be added later.

### Admin sign-in
An admin can change plans and see everyone's data, so being on `ADMIN_EMAILS` is not
enough:

- **The email must be verified.** Google accounts always are. For an email/password
  account, open Settings → Security and press the verify button. Without this, anyone
  could register an account with an admin's address.
- **The sign-in must be recent** (24 hours by default). When it is older, the admin page
  shows **Sign in again**. Change the limit with `ADMIN_MAX_SESSION_HOURS`.
- **2-step verification (optional).** Firebase supports it, but you must first upgrade
  the project to *Identity Platform* and enable MFA in Firebase (this can cost money
  and needs a way for admins to enrol, which the app does not have yet). Only then set
  `ADMIN_REQUIRE_MFA=true`; if you set it before enrolling, admins are locked out.

### Looking at a user's projects
In **Admin → Users → Usage**, an admin can open a user's project **read-only** to help
with a problem. Every look is written to **Admin → Activity**.

### One person needs more (or fewer) projects
**Admin → Users → Limits** sets the number of projects or team members for one person,
on top of their plan. The plan itself does not change.

---

## 10. Good to know

- Never commit `.env` files or Firebase service-account keys. If a secret is ever
  shared by mistake, create a new one and delete the old one.
- On Vercel the server runs as short-lived functions. The first request after a
  quiet period can be slow. If the database cannot be reached for a moment, visitors get
  a "try again" message (HTTP 503) and the next request reconnects by itself.
- Requests larger than about 4.5 MB are rejected by Vercel, even though the server
  accepts 10 MB.
- PO Processor and Data Formatter run entirely in the browser and work without an
  account.
