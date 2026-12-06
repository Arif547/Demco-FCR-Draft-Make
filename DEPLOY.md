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

## 9. Good to know

- Never commit `.env` files or Firebase service-account keys. If a secret is ever
  shared by mistake, create a new one and delete the old one.
- On Vercel the server runs as short-lived functions. The first request after a
  quiet period can be slow, and a request can fail if the database is unreachable
  at that moment; retrying works.
- Requests larger than about 4.5 MB are rejected by Vercel, even though the server
  accepts 10 MB.
- PO Processor and Data Formatter run entirely in the browser and work without an
  account.
