# White-Label Mobile Repair Shop Platform

A white-label platform for **repair booking**, **pre-owned phones**, and **accessories**, deployed entirely on **Cloudflare** with **zero terminal commands required**:

- **Single Cloudflare Worker** serving both the API (`/api/*`) and React SPA (Workers Static Assets)
- **Backend:** Hono (TypeScript)
- **Frontend:** React + Vite + TypeScript + Tailwind CSS + React Router
- **Database:** Cloudflare D1 (`mobile-db`, ID `8af1eb32-df8b-46c0-b9e6-6695d25f816a`) + Drizzle ORM
- **Storage:** Cloudflare R2 (`mobileshop-media`)
- **Auto-Deploy:** GitHub Actions applies D1 migrations (including idempotent default seed data), builds, and deploys on every push to `main`.

> **White-label rule:** Nothing shop-specific is hardcoded. Shop name, logo, favicon, theme colors, contact details, address, city, pages, menus, banners, SEO text, and footer are stored in D1.

---

## Phone-Friendly Setup (No Terminal Needed)

### Step 1: Create a Cloudflare API Token

1. On your phone browser, open the [Cloudflare Dashboard](https://dash.cloudflare.com/profile/api-tokens).
2. Tap **Create Token** → **Create Custom Token**.
3. Give it a name like `mobileshop-deploy`.
4. Under **Permissions**, add these **4 permissions**:
   - **Account** → **Workers Scripts** → **Edit**
   - **Account** → **D1** → **Edit**
   - **Account** → **Workers R2 Storage** → **Edit**
   - **Account** → **Account Settings** → **Read**
5. Under **Account Resources**, leave it as **Include** → your Cloudflare account.
6. Tap **Continue to summary** → **Create Token**.
7. **Copy the token** immediately (you won't be able to view it again).

### Step 2: Copy Your Cloudflare Account ID

1. Go to the [Cloudflare Dashboard](https://dash.cloudflare.com/).
2. Open **Workers & Pages**.
3. On the right side (or bottom on mobile), copy your **Account ID**.

### Step 3: Add GitHub Repository Secrets

1. Open your GitHub repository in the browser.
2. Go to **Settings** → **Secrets and variables** → **Actions**.
3. Tap **New repository secret** and add:
   - **`CLOUDFLARE_API_TOKEN`** — paste the token from Step 1
   - **`CLOUDFLARE_ACCOUNT_ID`** — paste the Account ID from Step 2

### Step 4: Push / Merge to `main`

Every push or merge to `main` automatically runs `.github/workflows/deploy.yml`:
1. `npm ci`
2. `npx wrangler d1 migrations apply DB --remote` (creates tables + inserts default settings, pages, menus, categories, sample products, and repair prices using `INSERT OR IGNORE`)
3. `npm run build` (TypeScript strict checks + Vite build)
4. `npx wrangler deploy`

### Step 5: Create Your Owner Account at `/admin/setup`

1. After the GitHub Action finishes with a green checkmark, open your deployed site URL in your browser and go to:
   ```text
   https://<your-worker-url>/admin/setup
   ```
2. Enter your **Owner name**, **Email address**, and a **Password (min 8 characters)**.
3. Tap **Create Owner Account**.
4. You will be signed in automatically and redirected to `/admin`.
5. **Security lock:** Once an owner account exists, `/admin/setup` is **permanently disabled on the server** (returns `403 Forbidden`).

---

## Optional: Set `SESSION_SECRET` in Cloudflare

For production session signing security:
1. In Cloudflare Dashboard, open **Workers & Pages** → **mobileshop-white-label** → **Settings** → **Variables and Secrets**.
2. Add a secret named `SESSION_SECRET` with a long random string.

---

## API Endpoints

- `GET /api/health` — Returns service status, timestamp, environment, and binding status (`DB`, `MEDIA`).
- `GET /api/public/config` — Returns white-label branding, theme, contact, SEO, and footer configuration.
- `GET /api/admin/setup/status` — Returns `{ needsSetup: boolean }`.
- `POST /api/admin/setup` — One-time owner creation (PBKDF2-hashed password). Permanently returns `403` once an admin exists.
- `GET /api/admin/me` — Returns the currently authenticated admin from the signed HttpOnly cookie.
