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
npx tsc --noEmit
npm run lint
npm test
npm run build
```

The unit suite mocks HTTP calls and must not contact a configured real backend.
It contains 135 tests, including five release safety regressions. Those five
can also be run with `npx vitest run src/config/release-config.test.ts`.
If the local execution sandbox prevents worker creation, use an approved test
process rather than changing or removing assertions.

`npm run build` requires `VITE_API_URL=/api/v1` or a valid HTTPS `/api/v1` URL and
the complete `VITE_CLINIC_WORKFLOW_CONTRACT`. Missing/HTTP/incomplete settings
fail the build. For reproducible baseline comparisons, this cleanup supplied
the documented non-secret contract as process variables without editing `.env`.

## Production

Vite outputs static deployment assets to `dist/`. Source tests, test fixtures,
audit reports and local logs are outside the production bundle. Publish only
that output; public assets are copied intentionally. In production, `vercel.json`
proxies `/api/:path*` over HTTPS to `https://massaj-backend-1.onrender.com/api/:path*`
with `no-store` cache headers while excluding `/api` from SPA `index.html` fallback.

Production remains **BLOCKED** by Zod's open high advisory, unverified backend
HTTPS, outstanding browser acceptance and backup/restore rehearsal.
Zod 3 remains in its existing range; a Zod 4 migration needs separate
authorization. The UI only validates scalar form fields with Zod, which limits
the demonstrated collection-exhaustion exposure but does not clear the advisory.

- [Final release status](docs/final-release-status.md)
- [API contract](../MASSAJ-BACKEND/docs/frontend-api-contract.md)
- [Production deployment and environment](../MASSAJ-BACKEND/docs/production-runbook.md)
- [Dependency security](../MASSAJ-BACKEND/docs/release-security.md)

Six historical root documents have verified archive copies under
`D:/MASSAJ-CRM-ARCHIVE/2026-11-28/frontend/`. After explicit approval on
2026-11-29, all six originals were removed only after checksum reverification.
Their old demo credentials, routes and backend assumptions are not current setup instructions.