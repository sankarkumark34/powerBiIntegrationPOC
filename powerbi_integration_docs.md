# 📊 PowerBI Integration — Full Project Documentation

> **Status:** ✅ Working  
> **Stack:** NestJS (API) + React + Vite (UI)  
> **Date:** 17 June 2026

---

## 🗂️ Project Structure

```
powerBI_Integration/
└── apps/
    ├── api/          ← NestJS Backend (Port 3000)
    └── ui/           ← React + Vite Frontend (Port 5173)
```

---

## 🏗️ Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                        BROWSER (UI)                             │
│   React App — http://localhost:5173                             │
│                                                                 │
│   ┌─────────────┐    ┌──────────────────────────────────────┐  │
│   │  Login Page  │───▶│        Dashboard Page                │  │
│   │  (/)         │    │  (/dashboard)                        │  │
│   └─────────────┘    │  - powerbi-client-react SDK View      │  │
│                       │  - iFrame Embed View                  │  │
│                       └──────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
           │  POST /api/auth/login                │  GET /api/powerbi/embed-info
           ▼                                      ▼
┌─────────────────────────────────────────────────────────────────┐
│                    API SERVER (NestJS)                           │
│                    http://localhost:3000                         │
│                                                                 │
│  AppController  ──▶  UsersService (bcrypt login validation)    │
│                  ──▶  PowerBIService (Azure AD token + embed)  │
│                                                                 │
│  PostgreSQL DB (users table — login credentials)               │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│              AZURE AD + POWER BI SERVICE                        │
│                                                                 │
│  1. POST → login.microsoftonline.com  → Access Token           │
│  2. GET  → api.powerbi.com/reports   → embedUrl, datasetId     │
│  3. POST → GenerateToken             → Embed Token              │
└─────────────────────────────────────────────────────────────────┘
```

---

## 🔧 API Layer — `apps/api`

### Tech Stack
| Item | Value |
|------|-------|
| Framework | NestJS v11 |
| Language | TypeScript |
| Database | PostgreSQL (via TypeORM) |
| Port | 3000 |
| HTTP Client | axios |
| Auth | bcryptjs (password hashing) |

### Run Command
```bash
npm run start:dev   # Watch mode (tsc + nest)
```

---

### 📁 Source Files

#### `src/main.ts` — Entry Point
- Bootstraps the NestJS app
- Enables **CORS** for `http://localhost:5173` (Vite UI)
- Listens on `PORT` env var or defaults to **3000**

```ts
app.enableCors({ origin: 'http://localhost:5173', credentials: true });
await app.listen(process.env.PORT ?? 3000);
```

---

#### `src/app.module.ts` — Root Module
Wires together all pieces:

| What | Detail |
|------|--------|
| `ConfigModule` | Loads `.env` globally across the whole app |
| `TypeOrmModule` | Connects to PostgreSQL using `.env` DB vars, `synchronize: true` in dev |
| `UsersModule` | Imported for auth/login |
| `AppController` | Single controller for all routes |
| `PowerBIService` | Registered as provider |

---

#### `src/app.controller.ts` — Route Handlers
Two routes:

| Route | Method | What it does |
|-------|--------|--------------|
| `/api/auth/login` | `POST` | Accepts `{username, password}`, validates via `UsersService`, returns `access_token` |
| `/api/powerbi/embed-info` | `GET` | Calls `PowerBIService.getEmbedConfig()`, returns embed token + URL |

**Login response shape:**
```json
{
  "access_token": "db-authenticated-token-admin-1718600000000",
  "user": { "id": 1, "username": "admin" }
}
```

**Embed info response shape:**
```json
{
  "embedToken": "<power-bi-embed-token>",
  "embedUrl": "https://app.powerbi.com/reportEmbed?reportId=...",
  "reportId": "c4e75d62-5bd9-453b-a5f5-b920a42a42d5"
}
```

---

#### `src/powerbi.service.ts` — Core Power BI Logic ⭐

This is the **heart** of the integration. Does 3 things in sequence:

**Step 1 — `getAccessToken()`**
- POSTs to Azure AD: `https://login.microsoftonline.com/{tenantId}/oauth2/v2.0/token`
- Uses `client_credentials` grant (Service Principal auth — no user interaction)
- Scope: `https://analysis.windows.net/powerbi/api/.default`
- Returns a bearer access token

**Step 2 — Fetch Report Details (inside `getEmbedConfig()`)**
- GETs from Power BI REST API: `/v1.0/myorg/groups/{workspaceId}/reports/{reportId}`
- Extracts `embedUrl` and `datasetId` from response

**Step 3 — Generate Embed Token**
- POSTs to: `/v1.0/myorg/groups/{workspaceId}/reports/{reportId}/GenerateToken`
- Body: `{ accessLevel: 'View' }`
- Returns the short-lived embed token used by the frontend

> ⚠️ **Important:** Uses the report-specific `GenerateToken` endpoint (not `/myorg/GenerateToken`) because this app authenticates as a **Service Principal**, not a user.

All values read from `.env`:
```ts
private readonly tenantId    = process.env.AZURE_TENANT_ID
private readonly clientId    = process.env.AZURE_CLIENT_ID
private readonly clientSecret = process.env.AZURE_CLIENT_SECRET
private readonly workspaceId = process.env.PBI_WORKSPACE_ID
private readonly reportId    = process.env.PBI_REPORT_ID
```

---

#### `src/users/` — Authentication Module

**`user.entity.ts`** — TypeORM entity mapped to `users` table:
| Column | Type | Note |
|--------|------|------|
| `id` | PrimaryGeneratedColumn | Auto-increment |
| `username` | string (unique) | Login username |
| `password` | string | **bcrypt-hashed** — never stored plain text |
| `createdAt` | Date | Auto-set by TypeORM |

**`users.service.ts`** — Business logic:
- `onModuleInit()` → Seeds **default admin user** on first startup if DB is empty
  - Username: `admin`, Password: `password123`
- `findByUsername()` → DB lookup by username
- `validateUser()` → compares plaintext password against bcrypt hash using `bcrypt.compare()`

**`users.module.ts`** — Registers the entity and exports `UsersService` for use in `AppController`

---

#### `.env` — Environment Config

```env
# Database
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=mysecretpassword
DB_DATABASE=highscale_db

# JWT (future use)
JWT_SECRET=super-secret-powerbi-react-token-key

# Azure AD — Service Principal (c1x env, currently active)
AZURE_TENANT_ID=your-azure-tenant-id
AZURE_CLIENT_ID=your-azure-client-id
AZURE_CLIENT_SECRET=your-azure-client-secret

# Power BI Workspace & Report (c1x env)
PBI_WORKSPACE_ID=your-powerbi-workspace-id
PBI_REPORT_ID=your-powerbi-report-id
```

> Two env configurations are present (c1x and Local) — the c1x one is currently **uncommented and active**.

---

## 🎨 UI Layer — `apps/ui`

### Tech Stack
| Item | Value |
|------|-------|
| Framework | React 18 + Vite |
| Language | TypeScript (TSX) |
| Routing | React Router DOM v6 |
| HTTP Client | axios |
| Power BI SDK | `powerbi-client-react` + `powerbi-client` |
| Styling | Vanilla CSS (CSS Variables — dark theme) |
| Port | 5173 |

### Run Command
```bash
npm run dev   # Vite dev server
```

---

### 📁 Source Files

#### `src/main.tsx` — Entry Point
Standard Vite + React bootstrap. Mounts `<App />` into `#root`.

---

#### `src/App.tsx` — Router Setup
Defines two routes:

| Path | Component | Purpose |
|------|-----------|---------|
| `/` | `<Login />` | Login form |
| `/dashboard` | `<Dashboard />` | Power BI report viewer |

---

#### `src/index.css` — Global Design System (CSS Variables)
All colors, spacing, and fonts defined as CSS variables:

| Variable | Value | Use |
|----------|-------|-----|
| `--bg` | `#0a0b0f` | Page background (deep dark) |
| `--surface` | `#13151f` | Card/panel background |
| `--sidebar-bg` | `#0f1117` | Sidebar background |
| `--accent` | `#6366f1` | Indigo — buttons, active states |
| `--text-h` | `#e2e8f0` | Heading text |
| `--text` | `#94a3b8` | Body text |
| `--error` | `#f87171` | Error red |
| `--success` | `#4ade80` | Success green |
| `--font` | Inter (Google Fonts) | Typography |

---

#### `src/services/api.ts` — HTTP Layer (all API calls)

```ts
const API_BASE_URL = 'http://localhost:3000/api';

// Login
login(username, password) → POST /api/auth/login

// Fetch Power BI embed config
getPowerBIEmbedConfig(token) → GET /api/powerbi/embed-info
                                (sends Authorization: Bearer <token>)
```

---

#### `src/pages/Login.tsx` — Login Page

**Flow:**
1. User enters username + password
2. Calls `login()` from `api.ts`
3. On success → stores `access_token` in `localStorage`
4. Navigates to `/dashboard`
5. On failure → shows error message

**Hint shown on page:** `admin / password123`

---

#### `src/pages/Dashboard.tsx` — Main Report Viewer ⭐

**On Mount:**
1. Reads `auth_token` from `localStorage` (if missing → redirects to `/`)
2. Calls `getPowerBIEmbedConfig(token)` → gets `{ embedToken, embedUrl, reportId }`
3. Renders report using selected view mode

**Two View Modes (switchable via Sidebar):**

| Mode | Component | How it works |
|------|-----------|-------------|
| `sdk` (default) | `<PowerBIEmbed>` from `powerbi-client-react` | Uses official Power BI JS SDK, full interactivity |
| `iframe` | Native `<iframe>` | Simple iframe embed using `embedUrl` |

**UI States:**
- ⏳ **Loading** — Spinner shown while fetching config
- ✅ **Connected** — Green dot, report rendered
- ❌ **Error** — Red message with details

**SDK embed config:**
```ts
{
  type: 'report',
  id: embedConfig.reportId,
  embedUrl: embedConfig.embedUrl,
  accessToken: embedConfig.embedToken,
  tokenType: models.TokenType.Embed,
  settings: {
    panes: { filters: { expanded: false, visible: true } },
    background: models.BackgroundType.Transparent,
  }
}
```

---

#### `src/components/Sidebar.tsx` — Navigation Sidebar

- Fixed left sidebar (240px wide)
- Shows **PowerBI Integration** brand
- **Embed Mode** nav: switches between `SDK` and `iFrame` views
- Footer: user avatar (A), "Admin" label, **Sign out** button
- Hover animations on nav items
- Active item highlighted with indigo accent + left border

---

## 🔄 Full Request Flow (End-to-End)

```
USER clicks "Sign In"
        │
        ▼
UI: Login.tsx calls login("admin", "password123")
        │
        ▼
API: POST /api/auth/login
  → UsersService.validateUser()
  → bcrypt.compare() against DB hash
  → Returns { access_token: "db-authenticated-token-admin-..." }
        │
        ▼
UI: Stores token in localStorage, navigates to /dashboard
        │
        ▼
UI: Dashboard.tsx calls getPowerBIEmbedConfig(token)
        │
        ▼
API: GET /api/powerbi/embed-info
  → PowerBIService.getEmbedConfig()
     ├─ Step 1: POST to Azure AD → get Access Token
     ├─ Step 2: GET Power BI Report details → embedUrl
     └─ Step 3: POST GenerateToken → embedToken
  → Returns { embedToken, embedUrl, reportId }
        │
        ▼
UI: Renders <PowerBIEmbed> with embed config
        │
        ▼
BROWSER: Power BI Report renders inside SDK container ✅
```

---

## 🛡️ Authentication Model

| Layer | Mechanism |
|-------|-----------|
| UI ↔ API | Bearer token in `Authorization` header (stored in `localStorage`) |
| API ↔ Azure AD | OAuth 2.0 Client Credentials (Service Principal) |
| API ↔ Power BI | Bearer access token from Azure AD |
| Password storage | bcrypt hash (salt rounds: 10) in PostgreSQL |

> **Note:** The current token (`db-authenticated-token-...`) is a mock session token. JWT-based auth can be added later using the `JWT_SECRET` already present in `.env`.

---

## 📦 Key Dependencies

### API
| Package | Purpose |
|---------|---------|
| `@nestjs/common`, `@nestjs/core` | NestJS framework |
| `@nestjs/config` | `.env` loading |
| `@nestjs/typeorm` + `typeorm` | ORM for PostgreSQL |
| `pg` | PostgreSQL driver |
| `axios` | HTTP calls to Azure AD + Power BI |
| `bcryptjs` | Password hashing |

### UI
| Package | Purpose |
|---------|---------|
| `react`, `react-dom` | UI framework |
| `react-router-dom` | Client-side routing |
| `axios` | API calls |
| `powerbi-client-react` | Power BI SDK embed component |
| `powerbi-client` | Power BI models & types |

---

## 🚀 How to Run

```bash
# Terminal 1 — Start API
cd apps/api
npm run start:dev     # → http://localhost:3000

# Terminal 2 — Start UI
cd apps/ui
npm run dev           # → http://localhost:5173
```

**Login:** `admin` / `password123`

---

## ⚠️ Known Considerations

1. **PowerBINotAuthorizedException** — The Service Principal must be added as a **Member/Admin** in the Power BI Workspace (not just via Azure AD app roles). Do this in Power BI Admin Portal → Workspace Settings → Access.
2. **`synchronize: true`** in TypeORM — Fine for dev, but **disable in production** to avoid accidental schema drops.
3. **CORS** is locked to `localhost:5173` — update for production deployments.
4. **Token storage in localStorage** — Consider `httpOnly` cookies for better XSS protection in production.
5. **Two `.env` environments** — c1x (active) and Local (commented out). Switch by commenting/uncommenting the relevant block.
