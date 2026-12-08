# Tazama Config Studio

A web application for managing Tazama configuration tables (`network_map`, `rule`, `typology`) in the `configuration` database.

## Architecture

- **backend/** — NestJS 11 thin proxy (port 3015). Forwards auth to `auth-service` and data to `admin-service`.
- **frontend/** — Vite 7 + React 18 + TypeScript SPA (port 5176). MUI 7 + Ant Design 5 + Tailwind CSS 4.

### Backend Structure

```
backend/src/
├── main.ts                      # Bootstrap, Swagger setup, CORS, ValidationPipe
├── app.module.ts                # Root module (ConfigModule, HttpModule, Auth, Config)
├── auth/
│   ├── auth.controller.ts       # POST /auth/login
│   ├── auth.service.ts          # Proxies login to TAZAMA_AUTH_URL
│   ├── tazama-auth.guard.ts     # JWT guard using @tazama-lf/auth-lib
│   ├── auth.decorator.ts        # @Public(), @RequireClaims(), @RequireAnyClaims()
│   ├── user.decorator.ts        # @User() → injects AuthenticatedUser
│   ├── auth.types.ts            # AuthenticatedUser, AuthenticatedRequest types
│   └── dto/login.dto.ts         # Login DTO (username, password)
├── config/
│   ├── config.controller.ts     # CRUD endpoints for config tables
│   ├── config-proxy.service.ts  # Proxies requests to admin-service
│   ├── config.module.ts         # ConfigProxyModule
│   └── env.validation.ts        # Environment variable validation
└── services/
    └── admin-service-client.service.ts  # HTTP client for admin-service
```

### Frontend Structure

```
frontend/src/
├── App.tsx                      # Root component (AppProviders → AppRoutes)
├── main.tsx                     # Entry point
├── router/index.tsx             # Route definitions + ProtectedRoute
├── features/
│   ├── auth/
│   │   ├── contexts/AuthContext.tsx   # Auth state (localStorage token)
│   │   ├── pages/Login.tsx            # Login page (react-hook-form + yup)
│   │   └── services/authApi.ts        # Auth API client + JWT decoder
│   ├── config/
│   │   ├── pages/                     # NetworkMapPage, RulePage, TypologyPage (specs in __tests__)
│   │   ├── components/                # Config editors (NetworkMap, Rule, Typology) (specs in __tests__)
│   │   └── services/configApi.ts      # Config API client (CRUD + pagination)
│   └── dashboard/
│       ├── Dashboard.tsx             # Layout shell (AppBar, Drawer, SideNav)
│       └── components/               # TopBar, SideNav, Drawer, DashboardBoxes, UserCard
├── shared/
│   ├── components/ui/                # Shared UI components (Loader, etc.)
│   ├── config/                       # api.config, environment.config, routes.config
│   ├── providers/                    # AppProviders, ToastProvider
│   └── styles/index.css              # Global styles
├── common/Tables/CustomTable/        # Reusable DataGrid table component
└── utils/
    ├── constants.ts                  # Shared constants
    └── common/interceptor.ts         # Fetch 401 interceptor → redirect to login
```

## Quick Start

### Backend

```bash
cd backend
cp .env.example .env
npm install
npm run start:dev
```

Backend runs on `http://localhost:3015`. Swagger at `http://localhost:3015/api/docs` (development only — disabled when `NODE_ENV=production`).

### Frontend

```bash
cd frontend
npm install --legacy-peer-deps
npm run dev
```

Frontend runs on `http://localhost:5176`.

## API Endpoints

### Auth

| Method | Endpoint      | Description                              | Auth   |
| ------ | ------------- | ---------------------------------------- | ------ |
| `POST` | `/auth/login` | Login with username/password → JWT token | Public |

### Config (all require Bearer token)

| Method   | Endpoint                  | Description                                                             |
| -------- | ------------------------- | ----------------------------------------------------------------------- |
| `GET`    | `/config/:table`          | List records (paginated: `limit`, `offset`, `sort`, `order`, `filters`) |
| `GET`    | `/config/:table/:id/:cfg` | Get a single record by id and cfg                                       |
| `GET`    | `/config/network-map/:cfg` | Get a network map by cfg (single-key table)                            |
| `POST`   | `/config/:table`          | Create a new record                                                     |
| `PUT`    | `/config/:table/:id/:cfg` | Update a record by id and cfg                                           |
| `PUT`    | `/config/network-map/:cfg` | Update a network map by cfg (single-key table)                         |
| `DELETE` | `/config/:table/:id/:cfg` | Delete a record by id and cfg                                           |
| `DELETE` | `/config/network-map/:cfg` | Delete a network map by cfg (single-key table)                        |
| `POST`   | `/config/network-map/:cfg/activate` | Activate a network map                                       |
| `POST`   | `/config/network-map/:cfg/deactivate` | Deactivate a network map                                   |
| `POST`   | `/config/network-map/reload` | Reload the active network map                                    |

Where `:table` is one of `network-map`, `rule`, or `typology`.

The backend proxies these to the admin-service at:

```
GET    /v1/admin/configuration/{table}
GET    /v1/admin/configuration/{table}/{id}/{cfg}
POST   /v1/admin/configuration/{table}
PUT    /v1/admin/configuration/{table}/{id}/{cfg}
DELETE /v1/admin/configuration/{table}/{id}/{cfg}
```

## Authentication

- **Backend**: Uses `@tazama-lf/auth-lib` for JWT validation and claim checking. The `TazamaAuthGuard` validates the bearer token, checks required claims via `@RequireClaims()` / `@RequireAnyClaims()` decorators, and injects an `AuthenticatedUser` via the `@User()` decorator. `/auth/login` is rate-limited (5 requests/minute per client).
- **Frontend**: `AuthContext` manages login/logout state. JWT token is stored in `localStorage`. The token's `exp` claim is checked on startup and an expired session is logged out immediately. A fetch interceptor (`interceptor.ts`) clears the session and redirects to `/login` on `401` responses. Token decoding extracts user info (username, email, claims, tenantId, realm roles).

> **Token storage note:** the JWT lives in `localStorage`, which an XSS vulnerability could read. This is a conscious trade-off for the current deployment; a hardened alternative is an httpOnly cookie set by the backend. Track any move to that model as its own change (it requires a backend cookie endpoint and CSRF protection).

## Frontend Features

- **Login Page**: Form validation with `react-hook-form` + `yup` (email + password)
- **Dashboard**: Layout shell with collapsible side navigation, top bar with user avatar
- **Config Pages**: Full CRUD for `network_map`, `rule`, and `typology` tables
  - Paginated data table using MUI DataGrid (`CustomTable`)
  - Create / Edit / View / Delete dialogs
  - Specialized config editors:
    - `NetworkMapConfigEditor` — Messages with typology/rule references (fetches typologies for dropdown)
    - `RuleConfigEditor` — Parameters, exit conditions, bands, and cases
    - `TypologyConfigEditor` — Rules with weights, expression, and workflow config (fetches rules for dropdown)
- **Toast Notifications**: Success/error/warning/info toasts via `ToastProvider`
- **Tenant-aware**: Rule and Typology pages prefix record IDs with the tenant ID from the JWT token

## Environment

### Backend

| Variable               | Description                        | Default                 |
| ---------------------- | ---------------------------------- | ----------------------- |
| `PORT`                 | Backend port                       | `3015`                  |
| `NODE_ENV`             | Node environment                   | `development`           |
| `TAZAMA_AUTH_URL`      | Auth-service base URL (no `/v1/auth`) | _(required)_         |
| `ADMIN_SERVICE_URL`    | Admin-service base URL             | _(required)_            |
| `AUTH_PUBLIC_KEY_PATH` | Keycloak public key path           | _(required)_            |
| `CERT_PATH_PUBLIC`     | Public certificate path            | _(required)_            |
| `FUNCTION_NAME`        | Function name                      | _(required)_            |
| `CORS_ORIGINS`         | Comma-separated allowed browser origins. Unset → only the dev origin (`http://localhost:5176`); set empty → no origins (fail closed). | _(dev origin)_ |
| `HTTP_TIMEOUT_MS`      | Outbound timeout (ms) for auth-service and admin-service calls. Must be a positive integer; anything else (0, `.5`, `10s`) aborts startup. | `10000` |
| `CONFIG_READ_CLAIMS`   | Comma-separated claims that authorize read (GET/HEAD) config routes. Empty/unset → no gating. | _(none)_ |
| `CONFIG_WRITE_CLAIMS`  | Comma-separated claims that authorize write (POST/PUT/PATCH/DELETE) config routes. Empty/unset → no gating. | _(none)_ |
| `CONFIG_ACTIVATE_CLAIMS` | Comma-separated claims that authorize the network-map activate/deactivate/reload routes (a distinct class from write). If unset, these routes fall back to `CONFIG_WRITE_CLAIMS` so activate is never weaker than write. Unset on both → no gating. | _(falls back to write claims)_ |
| `TRUST_PROXY`          | Fastify `trust proxy` value so client IPs (and per-IP login rate limiting) reflect the real requester behind a proxy. Prefer a **hop count** (e.g. `1` for a single load balancer) or the proxy's IP/subnet rather than `true`: with `true` the client controls `X-Forwarded-For` and can dodge the per-IP login limit by varying it. Unset → disabled. **Set this behind a load balancer**, otherwise all clients share one login rate-limit bucket. | _(unset)_ |
| `TRUSTED_PROXY`        | Comma-separated proxy address(es) (IP, IP/prefix or `loopback`) that a numeric `TRUST_PROXY` hop count applies to. Only these peers may set `X-Forwarded-For`; any other direct client is ignored, so it can't spoof `request.ip`. Invalid or unrecognized entries (e.g. `uniquelocal`, `10.0.0.0/`) are ignored with a warning rather than trusted. Recommended whenever `TRUST_PROXY` is a hop count (e.g. `TRUST_PROXY=1`, `TRUSTED_PROXY=10.0.0.0/8`). | _(unset)_ |
| `LOGIN_RATE_LIMIT`     | Max `/auth/login` attempts per client IP per window. Must be a positive integer. | `5` |
| `LOGIN_RATE_TTL_MS`    | Login rate-limit window, in milliseconds. Must be a positive integer. | `60000` |

> **Production signing key:** `backend/public-key.pem` is the public half of the Tazama **test** key pair. Its private key is published in the public `tazama-lf/tazama-stack` repo (`core/auth/test-private-key.pem`), so anyone can sign tokens this key accepts — for any tenant. Never use it outside local development. In every other environment, mount that environment's verification key (secret or volume) and point `CERT_PATH_PUBLIC` at it. `@tazama-lf/auth-lib` reads `CERT_PATH_PUBLIC` and verifies incoming tokens with it (`readFileSync` → `jsonwebtoken.verify`), so this is the key file the service actually uses.

### Frontend

| Variable             | Description                              | Default                 |
| -------------------- | ---------------------------------------- | ----------------------- |
| `VITE_API_BASE_URL`  | Backend URL                              | `http://localhost:3015` |
| `VITE_APP_TITLE`     | App title                                | `Tazama Config Studio`  |
| `VITE_APP_ENV`       | App environment                          | `development`           |
| `VITE_ALLOWED_HOSTS` | Comma-separated allowed hosts (or `all`) | _(none)_                |

## Key Dependencies

### Backend

- NestJS 11 (Fastify adapter via `@nestjs/platform-fastify`), `@nestjs/axios`, `@nestjs/config`, `@nestjs/swagger`
- `@tazama-lf/auth-lib` 4.0.0, `@tazama-lf/frms-coe-lib` ^8.3.0
- `jsonwebtoken`, `class-validator`, `class-transformer`

### Frontend

- React 18, React Router 7, Vite 7
- MUI 7 (`@mui/material`, `@mui/x-data-grid`), Ant Design 5
- Tailwind CSS 4, `react-hook-form` + `yup`, `lucide-react`, `react-icons`

## Test Coverage

This project enforces minimum test coverage thresholds across all packages (backend and frontend). Coverage is measured for lines, branches, functions, and statements.

- **Backend**: Jest, 95% coverage threshold for all metrics
- **Frontend**: Jest, 95% coverage threshold for all metrics

## Running Coverage Locally

### Backend

```bash
cd backend
npm run test:cov
```

Coverage reports are output to `backend/coverage/` in JSON, LCOV, Clover, and text formats.

### Frontend

```bash
cd frontend
npm run test:cov
```

Coverage reports are output to `frontend/coverage/` in the same formats.

## Coverage Configuration

| Package  | Tool   | Config Location                                  |
| -------- | ------ | ------------------------------------------------ |
| Backend  | Jest   | `backend/package.json` (`jest` key)              |
| Frontend | Jest   | `frontend/jest.config.cjs` (`coverageThreshold`)  |

Both are configured with 95% thresholds for all metrics (lines, branches, functions, statements). Tests fail locally if coverage drops below the threshold.

## Linting

ESLint is configured for both backend and frontend. Run linting locally with:

```bash
# Backend
cd backend && npm run lint

# Frontend
cd frontend && npm run lint
```

> **Note**: The GitLab CI lint pipeline (`.gitlab-ci.yml`) was removed because the available CI runners do not have a compatible Node.js/npm environment (shell executor has Node v14/npm v6 which doesn't support workspace commands or lockfileVersion 3). Linting should be run locally before merging.
