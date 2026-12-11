# 🏫 Campus Resource Booking System

Full-stack web app for booking **study rooms, lab computers, lecture halls and equipment** on a university campus.

- **Student** – browse/filter resources, view a weekly calendar, request bookings, cancel, get notifications
- **Staff** – approve / reject requests, analytics dashboard
- **Admin** – everything staff can do + manage resources (with image upload) and users/roles

## 🔗 Live URLs (fill in after deployment)

| Service  | URL |
|----------|-----|
| Frontend | `https://YOUR-APP.vercel.app` |
| Backend  | `https://YOUR-API.onrender.com` |
| Health   | `https://YOUR-API.onrender.com/api/health` |

## 🔑 Test credentials (password for all: `Password123!`)

| Role    | Email |
|---------|-------|
| Admin   | admin@campus.edu |
| Staff   | staff@campus.edu |
| Student | student@campus.edu |

## 🧱 Tech stack

| Layer | Tech |
|-------|------|
| Frontend | React 18, Vite, React Router (protected route guards), Recharts |
| Backend | Node.js, Express, REST `/api/v1`, express-validator |
| Database | **MongoDB** + Mongoose (9 collections, references, schema validation, indexes, migrations, seed) |
| Auth | bcrypt (12 rounds), JWT access token (15m) + **rotating** refresh tokens (hashed, TTL index) |
| Real-time | WebSockets (`ws`) – live notifications |
| Background jobs | `node-cron` – booking reminders (email + in-app) & housekeeping |
| File uploads | Cloudinary (falls back to local disk in dev) |
| Tests | Jest + Supertest (backend), Vitest + Testing Library (frontend) |
| CI/CD | GitHub Actions → Render (API) + Vercel (client) |

## 🏗️ Architecture

```
┌────────────┐  HTTPS (REST /api/v1)   ┌──────────────┐  Mongoose  ┌───────────────┐
│  React SPA │ ──────────────────────▶ │ Express API  │ ─────────▶ │ MongoDB Atlas │
│  (Vercel)  │ ◀── WebSocket /ws ───── │ (Render)     │            └───────────────┘
└────────────┘                         │  + cron jobs │ ───────▶ Cloudinary (images)
                                       └──────────────┘ ───────▶ SMTP (emails)
```

## 🗄️ Data model (9 collections)

```mermaid
erDiagram
  DEPARTMENTS ||--o{ USERS : has
  DEPARTMENTS ||--o{ RESOURCES : owns
  RESOURCE_TYPES ||--o{ RESOURCES : classifies
  RESOURCES }o--o{ AMENITIES : "amenities[] (many-to-many)"
  USERS ||--o{ BOOKINGS : makes
  USERS ||--o{ BOOKINGS : "reviews (reviewed_by)"
  RESOURCES ||--o{ BOOKINGS : booked
  USERS ||--o{ NOTIFICATIONS : receives
  USERS ||--o{ REFRESH_TOKENS : owns
  USERS ||--o{ AUDIT_LOGS : performs
```

How MongoDB covers the "relational integrity" parts of the rubric:

| Rubric item | Implementation |
|---|---|
| Foreign keys | `ObjectId` references + a Mongoose validator that **rejects a reference to a document that does not exist** (`server/src/models/index.js`) |
| Schema validation | Mongoose schemas (types, enums, min/max, required) **and** DB-level `$jsonSchema` validators (`migrations/002_database_level_validation.js`) |
| Migrations | Versioned runner `server/src/db/migrate.js` + files in `server/src/db/migrations/` (`npm run migrate`) |
| Seed scripts | `server/src/db/seed.js` – idempotent demo data (`npm run seed`) |
| Indexing | Compound index `bookings(resource, start_time, end_time)` for overlap/calendar queries, `user+start_time`, `status`, unique `email`, TTL index on refresh tokens, etc. |
| Aggregation | Dashboard uses MongoDB aggregation pipelines (`routes/dashboard.js`) |
| Double-booking safety | "insert, then verify" using ordered `_id`s – works on standalone MongoDB and across several server instances (`routes/bookings.js`) |

## ✅ Requirements checklist (from the spec)

| Requirement | Where |
|---|---|
| Component-based SPA + client routing + **protected route guards** | `client/src/components/ProtectedRoute.jsx`, `App.jsx` |
| Responsive 1440 / 768 / 375 + WCAG AA (contrast, keyboard, skip link, aria) | `client/src/styles.css` |
| **Dashboard** with charts, **server-side pagination**, multi-criteria filtering, real-time form validation | `Dashboard.jsx`, `Resources.jsx`, `Review.jsx`, `ResourceDetail.jsx`, `Register.jsx` |
| REST API, versioning `/api/v1`, correct status codes, central error handler | `server/src/app.js`, `middleware/errors.js` |
| bcrypt + JWT + refresh rotation, **3 roles** with backend RBAC middleware | `routes/auth.js`, `middleware/auth.js` |
| ≥3 advanced workflows | (1) WebSocket notifications (2) cron jobs: reminders + housekeeping (3) Cloudinary image upload (+ email, approval workflow, race-safe booking) |
| 6–8+ related collections, references, migrations, seeds, indexes | `server/src/models/index.js`, `server/src/db/*` |
| OWASP: **NoSQL injection** (`$operator` stripping + validators), XSS sanitization, strict CORS, helmet, rate limiting, env secrets, regex escaping | `app.js`, `utils/sanitize.js`, `routes/auth.js` |
| ≥15 automated tests | `server/tests/*` (~36) + `client/src/tests/*` (14) |
| CI/CD on push to `main`, `/api/health`, README | `.github/workflows/ci.yml`, `app.js` |

## 💻 Run locally (VS Code)

Prerequisites: Node 20+ and a MongoDB (either **Atlas free cluster** – easiest – or MongoDB Community on your machine).

```bash
# 1) install everything
npm run install:all

# 2) configure
cp server/.env.example server/.env      # Windows PowerShell: copy server\.env.example server\.env
cp client/.env.example client/.env      # Windows PowerShell: copy client\.env.example client\.env
#    edit server/.env -> MONGODB_URI (see below) and the two JWT secrets

# 3) create collections/indexes + demo data
npm run seed

# 4) run (two terminals)
npm run dev:server     # http://localhost:4000/api/health
npm run dev:client     # http://localhost:5173
```

### MongoDB option A – Atlas (cloud, free, also what you deploy with)
1. Sign up at mongodb.com/atlas → create a free **M0** cluster.
2. *Database Access* → add a user (username + password).
3. *Network Access* → allow your IP (use `0.0.0.0/0` for development / Render).
4. *Connect → Drivers* → copy the string and put your database name in it:
   `MONGODB_URI=mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/campus_booking?retryWrites=true&w=majority`
   (special characters in the password must be URL-encoded, e.g. `@` → `%40`).

### MongoDB option B – local
Install MongoDB Community Server (+ Compass), make sure the service is running, then use
`MONGODB_URI=mongodb://127.0.0.1:27017/campus_booking` (use `127.0.0.1`, not `localhost`).

### Tests
```bash
npm --prefix client test
# backend unit tests (no database needed) - integration tests are skipped automatically:
npm --prefix server test
# backend integration tests (needs a SEPARATE test database - it is DROPPED each run!):
TEST_MONGODB_URI=mongodb://127.0.0.1:27017/campus_booking_test npm --prefix server test
# PowerShell:  $env:TEST_MONGODB_URI="mongodb://127.0.0.1:27017/campus_booking_test"; npm --prefix server test
```

## ☁️ Deploy online (mandatory in the rubric)

1. **Database** – the Atlas cluster from above (allow `0.0.0.0/0` in Network Access so Render can connect).
2. **Push to GitHub** (feature branches + PRs, every team member commits).
3. **Backend on Render** – New → Blueprint (uses `render.yaml`) or Web Service with root dir `server`, build `npm install`, start `npm start`. Env vars: `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CLIENT_ORIGIN=<your vercel url>`, optional `CLOUDINARY_URL`, SMTP vars. Migrations run automatically on boot. Seed once: Render shell → `npm run seed`.
4. **Frontend on Vercel/Netlify** – root dir `client`, build `npm run build`, output `dist`, env `VITE_API_URL=<your render url>`.
5. **CI/CD** – in Render and Vercel create *Deploy Hooks*; add GitHub secrets `RENDER_DEPLOY_HOOK_URL`, `VERCEL_DEPLOY_HOOK_URL`, `BACKEND_URL`. Every push to `main` runs tests → deploys → smoke-tests `/api/health`.
6. Put the real URLs in the table at the top of this README.

> Tip: free Render instances sleep after inactivity – open `/api/health` a minute before your defense.

## 📅 Milestone mapping

| Milestone | Deliverables in this repo |
|---|---|
| M1 (wk 1-4) | `docs/openapi.yaml`, data model above, SRS & wireframes (write in the report) |
| M2 (wk 5-10) | models, migrations, seeds, auth + RBAC, core API, staging backend |
| M3 (wk 11-18) | React UI, WebSockets, uploads, dashboard |
| M4 (wk 19-24) | tests, CI/CD, hardened HTTPS deploy, report + defense |
