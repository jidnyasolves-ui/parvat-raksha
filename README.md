# ParvatRaksha — Landslide Risk & Safety Platform (Northeast India)

ParvatRaksha helps people across the eight Northeastern states of India (Arunachal Pradesh, Assam, Manipur, Meghalaya, Mizoram, Nagaland, Sikkim, and Tripura) check rainfall, view landslide risk maps, read verified warnings, explore historical landslide records, check satellite imagery, and report hazards.

---

## Architecture Overview

- **Frontend:** React 19 + TypeScript + Vite + Tailwind CSS + Leaflet + Recharts
- **Backend API:** Node.js (Express) in `server.ts` serving both `/api/*` and the production build from `dist/`
- **Database:** PostgreSQL with **PostGIS** extension (managed via Drizzle ORM in `src/db/`)
- **Authentication & RBAC:**
  - Visitors can view public maps, warnings, historical records, and satellite previews without signing in.
  - Regular users sign up/log in (local accounts or optional Firebase Google Sign-In) to submit community reports, track verification status, and manage notification preferences.
  - **Single Administrator** access is strictly enforced server-side (`requireAdmin` middleware). Regular users cannot reach admin actions by URL or API request.
- **Optional Python FastAPI Service:** Located under `backend/` for authenticated Sentinel-1 SAR / Sentinel-2 NDVI / NASA GPM raw raster processing when credentials are provided.

---

## Data Honesty Policy

Every measurement clearly distinguishes **live**, **historical**, and **demo** sources:
- **Live weather:** Open-Meteo API (when a station has no live feed or its reading is older than 48 hours, the map displays **Risk unknown** instead of Low Risk).
- **Historical records:** GSI landslide inventory (8,535 records), NRSC/ISRO Landslide Atlas (2023), NASA POWER historical rainfall, and OpenStreetMap nearby places.
- **Satellite imagery:** Real ESA Sentinel-2 L2A previews, Sentinel-1 SAR metadata, Esri World Imagery basemap, and NASA GIBS GPM IMERG rainfall tiles (delayed ~14–36h).
- **Demo examples:** Quarantined in Demo Mode only and never sent to real users.
- **Missing feeds:** Shown honestly as **Data unavailable** — never replaced with sample values or unverified warnings.

---

## Requirements

- **Node.js** 20+ (tested on Node 22)
- **npm** 10+
- **PostgreSQL 14+ with PostGIS extension** enabled (`CREATE EXTENSION IF NOT EXISTS postgis;`)
- *(Optional)* Python 3.11+ for `backend/` satellite raster processing

---

## 1. Run Locally

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Create `.env` from `.env.example`:**
   ```bash
   cp .env.example .env
   ```
   Fill in your PostgreSQL connection values (`SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, and for migrations `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD`) and any optional keys below. Never commit `.env` to Git.

3. **Start PostgreSQL with PostGIS** and ensure the database exists with `postgis` enabled.

4. **Push database schema:**
   ```bash
   npx drizzle-kit push --config=src/db/drizzle.config.ts
   ```

5. **Run in development:**
   ```bash
   npm run dev
   ```
   The app and API run together on `http://localhost:3000`.

6. **Verify TypeScript and production build locally:**
   ```bash
   npm run lint
   npm run build
   NODE_ENV=production npm start
   ```

---

## 2. Build & Start Commands (Production)

| Setting | Command |
| :--- | :--- |
| **Install command** | `npm ci` |
| **Build command** | `npm run build` |
| **Start command** | `npm start` |
| **Health check path** | `/api/health` |
| **Default port** | `3000` (honours `process.env.PORT`) |

`npm run build` runs:
1. `vite build` → compiles the React frontend and copies `src/assets/` into `dist/`.
2. `esbuild server.ts --bundle --platform=node --format=esm --packages=external --outfile=dist/server.js` → compiles the Node/Express server into `dist/server.js`.

`npm start` runs `node dist/server.js`, which serves both `/api/*` and the compiled SPA from `dist/` with no dev-dependency (`tsx`) required at runtime.

---

## 3. Environment Variables (Server-Side Only)

Configure these as secrets / environment variables on your hosting provider. **Do not prefix private secrets with `VITE_`.**

### Required for Core Full-Stack App
| Variable | Purpose |
| :--- | :--- |
| `PORT` | Server port (default `3000`; most platforms inject this automatically) |
| `NODE_ENV` | Set to `production` when deployed |
| `APP_URL` | Public HTTPS URL of your deployed site |
| `SQL_HOST` | PostgreSQL / PostGIS host |
| `SQL_USER` | Database user |
| `SQL_PASSWORD` | Database password |
| `SQL_DB_NAME` | Database name |
| `SQL_ADMIN_USER` | Admin DB user (used for schema migrations / Drizzle) |
| `SQL_ADMIN_PASSWORD` | Admin DB password |

### Administrator Access (Choose One)
- **Recommended for production:** Set `ADMIN_PASSCODE` (and optionally `ADMIN_EMAIL`) in server secrets. First-run web setup is automatically disabled when `ADMIN_PASSCODE` is set.
- **Alternative:** Leave `ADMIN_PASSCODE` empty and complete the one-time setup form at `/admin/login` immediately after deploying (locked atomically after the first admin is created).

### Optional: Restricted Satellite & Official Weather Feeds
| Variable | Enables |
| :--- | :--- |
| `IMD_API_KEY` | Official IMD rainfall feeds |
| `DATA_GOV_IN_API_KEY` | Data.gov.in rainfall datasets |
| `EARTHDATA_TOKEN` | Raw NASA GPM IMERG NetCDF4 & ASF Sentinel-1 SAR pixels |
| `CDSE_USERNAME` / `CDSE_PASSWORD` | Copernicus Data Space Ecosystem downloads |
| `SENTINELHUB_CLIENT_ID` / `SENTINELHUB_CLIENT_SECRET` | Sentinel Hub processing |
| `GEE_PROJECT_ID` / `GEE_SERVICE_ACCOUNT_JSON` | Calibrated Sentinel-2 NDVI / dNDVI processing |

### Optional: External Notification Channels
*(In-app persistent inbox and foreground browser alerts work without these.)*
| Variable | Enables |
| :--- | :--- |
| `RESEND_API_KEY` or `SENDGRID_API_KEY` or `SMTP_*` + `ALERT_FROM_EMAIL` | Email alerts to opted-in users |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | SMS alerts to opted-in users |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Background (closed-tab) browser Web Push |

### Optional: Firebase Google Sign-In
`firebase-applet-config.json` contains only public client Firebase config (safe in frontend bundles). For Google Sign-In on a new domain, add your deployed domain under **Firebase Console → Authentication → Settings → Authorized domains**. For server-side Firebase token verification (`firebase-admin`), set `GOOGLE_APPLICATION_CREDENTIALS` or your platform's service account env var.

---

## 4. Connect GitHub

1. Create a new **private** repository on GitHub (recommended while configuring secrets).
2. In your project folder (or via AI Studio's GitHub sync button):
   ```bash
   git init
   git add .
   git status   # verify .env is NOT listed (ignored by .gitignore)
   git commit -m "Initial ParvatRaksha deployment setup"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```
3. Double-check `.gitignore` ignores `.env*` (keeping only `!.env.example`), `node_modules/`, and `dist/`.

---

## 5. Deploy Outside Google AI Studio

You can deploy this Node.js + PostgreSQL/PostGIS app to any container/Node host such as **Render**, **Railway**, **Fly.io**, or **Google Cloud Run**.

1. **Provision PostgreSQL with PostGIS:**
   - Enable the PostGIS extension on the database (`CREATE EXTENSION IF NOT EXISTS postgis;`).
   - Run schema push once: `npx drizzle-kit push --config=src/db/drizzle.config.ts`.
   - Load/sync initial datasets from the Admin Console (`/admin`) or CLI scripts in `server/` (`ingestCli.ts`, `extendedIngestCli.ts`, `satelliteIngestCli.ts`).
2. **Create a Web Service connected to your GitHub repo:**
   - **Build command:** `npm run build`
   - **Start command:** `npm start`
   - **Health check:** `/api/health`
   - Add the required environment variables listed above (`NODE_ENV=production`, `APP_URL`, `SQL_*`, `ADMIN_PASSCODE`, optional feeds/notification keys).
3. **Configure Authentication Domains:**
   - If using Google Sign-In, add your deployed HTTPS domain to Firebase Authorized Domains.
4. **Verify After Deploy:**
   - Open `/api/health` → confirm HTTP 200.
   - Confirm public pages load, risk maps display the 8 Northeast states, and missing districts show **Risk unknown**.
   - Test regular user sign-up/login and verify `/api/admin/users` returns `401` when logged out and `403` for regular users.
   - Sign in at `/admin/login` with your admin account and confirm **Admin Console** works.
   - Optional: Deploy `backend/` (Python FastAPI) separately if you enable authenticated Sentinel-1 SAR or Sentinel-2 NDVI processing.

---

## Troubleshooting

- **Missing live weather / “Risk unknown”:** Check `/api/alerts/rules` or Admin Console sync status; verify outbound HTTPS access to `api.open-meteo.com`.
- **Database connection error:** Verify `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, SSL requirements of your host, and that the `postgis` extension is enabled.
- **No emails/SMS sent:** In-app notifications work out of the box; email/SMS require adding provider keys above and explicit user consent.
