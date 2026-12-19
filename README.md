# MASSAJ CRM frontend

React 19, TypeScript and Vite UI for a children's massage and rehabilitation
center. One owner manages clients, children/parents, services, appointments and
attendance, cash, reports and settings. Parents have a separate private workspace
for their children, progress, family wallet and notifications.

The owner sidebar retains seven primary entries. Compatibility redirects,
cookie authentication, pending-operation recovery and the responsive UI are
preserved. There are no built-in demo accounts or local financial substitutes.

## Local setup

Use Node.js 24 and npm with the committed lockfile:

```sh
npm ci
npm run dev
```

Create a private `.env` from `.env.example`. Use `VITE_API_URL=/api/v1` for the
local same-origin proxy. The development UI runs on `http://localhost:3001`;
`VITE_DEV_PROXY_TARGET` defaults to `http://127.0.0.1:3000`. Configure the backend
to allow that frontend origin and supply the complete v1 workflow contract
documented in [the production runbook](../MASSAJ-BACKEND/docs/production-runbook.md).
Never put secrets in `VITE_*`: these values are public browser bundle contents.

Start and provision the backend using [its setup guide](../MASSAJ-BACKEND/README.md).
This frontend does not create a database or seed login credentials.

## Quality checks

```sh
npm run api:check
npm run typecheck
npm run lint
npm test
npm run build
npm run production:check
```

The unit suite mocks HTTP calls and must not contact a configured real backend.
Release safety regressions can also be run with
`npx vitest run src/config/release-config.test.ts`.
If the local execution sandbox prevents worker creation, use an approved test
process rather than changing or removing assertions.

`npm run build` requires exactly `VITE_API_URL=/api/v1` and
the complete `VITE_CLINIC_WORKFLOW_CONTRACT`. Missing/HTTP/incomplete settings
fail the build. `.env.production` is private and ignored by Git: set these two
public values in the existing Vercel project's Production environment as well.
Copy the non-secret workflow JSON from `.env.example` without changing its paths.
The project uses Oxlint for `npm run lint`; an ESLint command is not configured.
Playwright E2E is not configured. Unit/DOM test results do not establish real
browser authentication, cookie forwarding or production CRUD acceptance.

## Production

Vite outputs static deployment assets to `dist/`. Source tests, test fixtures,
audit reports and local logs are outside the production bundle. Publish only
that output; public assets are copied intentionally. In production, `vercel.json`
proxies `/api/:path*` over verified HTTPS to `https://209.97.191.118/api/:path*`
with `no-store` cache headers while excluding `/api` from SPA `index.html` fallback.

Browser requests use `https://massaj-crm-uz.vercel.app/api/v1/...`; the browser
does not call the VPS directly. The API rewrite precedes the SPA fallback, so
deep links and refresh continue to serve the app while API errors keep their
HTTP status and JSON body. Access tokens stay in memory; the HttpOnly refresh
cookie is sent with `credentials: include`. Refresh is single-flight and
rotating-cookie requests are not automatically replayed after ambiguous errors.

`api:check` reads the live, TLS-validated OpenAPI and compares frontend service
paths, methods, DTO fields and query names. It reports incomplete Swagger
response schemas rather than inventing types. `production:check` makes public
GET requests only: health, direct/proxied contract equality, SPA deep links and
anonymous rejection. Neither script logs in or writes business data.

Use only the existing Vercel project connected to `final-frontend`. Verify its
Production branch and environment before deploying. A Git push alone is not
proof that the public alias serves the new commit; inspect the Vercel deployment
and rerun public checks. Authenticated acceptance requires approved test accounts
and an isolated environment for payments, attendance and other mutations.

- [Current production integration report](docs/production-integration-2026-12-12.md)
- [Production contract audit](docs/production-contract-audit.md)
- [Historical release status](docs/final-release-status.md)
- [API contract](../MASSAJ-BACKEND/docs/frontend-api-contract.md)
- [Production deployment and environment](../MASSAJ-BACKEND/docs/production-runbook.md)
- [Dependency security](../MASSAJ-BACKEND/docs/release-security.md)

Six historical root documents have verified archive copies under
`D:/MASSAJ-CRM-ARCHIVE/2026-11-28/frontend/`. After explicit approval on
2026-11-29, all six originals were removed only after checksum reverification.
Their old demo credentials, routes and backend assumptions are not current setup instructions.
