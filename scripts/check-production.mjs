import { createHash } from 'node:crypto';

// Public, read-only smoke checks. Never load credentials or send production mutations.
const frontend = 'https://massaj-crm-uz.vercel.app';
const backend = 'https://209.97.191.118';
let failures = 0;

async function check(url, inspect) {
  const start = performance.now();
  try {
    const response = await fetch(url, {
      method: 'GET',
      credentials: 'omit',
      redirect: 'error',
      headers: { Accept: 'application/json, text/html;q=0.8' },
      signal: AbortSignal.timeout(20_000),
    });
    const body = await response.text();
    const result = inspect(response, body);
    console.log(`${result.ok ? 'PASS' : 'FAIL'} GET ${url} HTTP ${response.status} ${Math.round(performance.now() - start)}ms: ${result.detail}`);
    if (!result.ok) failures++;
    return { response, body };
  } catch (error) {
    failures++;
    console.error(`BLOCKED GET ${url}: ${error.cause?.code ?? error.name}`);
    return null;
  }
}

for (const origin of [backend, frontend]) {
  await check(`${origin}/api/v1/health`, (response, body) => {
    const data = JSON.parse(body);
    return {
      ok: response.status === 200 && data.status === 'ok' && data.database === 'up' &&
        data.migrations?.pendingCount === 0 && data.migrations?.unfinishedCount === 0,
      detail: `database=${data.database}, applied=${data.migrations?.appliedCount}, pending=${data.migrations?.pendingCount}, redis=${data.redis?.status}`,
    };
  });
}

const contracts = [];
for (const origin of [backend, frontend]) {
  contracts.push(await check(`${origin}/api/docs-json`, (response, body) => ({
    ok: response.status === 200 && Boolean(JSON.parse(body).paths),
    detail: `OpenAPI SHA-256 ${createHash('sha256').update(body).digest('hex')}`,
  })));
}
if (contracts.every(Boolean)) {
  const matches = contracts[0].body === contracts[1].body;
  console.log(`${matches ? 'PASS' : 'FAIL'} Direct/proxied OpenAPI contents match.`);
  if (!matches) failures++;
}

for (const route of ['/', '/login', '/dashboard/super-admin/clients', '/dashboard/parent/profile', '/404']) {
  await check(`${frontend}${route}`, (response, body) => ({
    ok: response.status === 200 && response.headers.get('content-type')?.includes('text/html') && body.includes('id="root"'),
    detail: 'SPA document / deep-link delivery (client interactions are not tested)',
  }));
}

for (const route of ['/auth/me', '/parents?limit=1', '/children?limit=1', '/payments?limit=1', '/analytics/dashboard']) {
  await check(`${frontend}/api/v1${route}`, (response, body) => ({
    ok: response.status === 401 && response.headers.get('content-type')?.includes('application/json') && !body.includes('<!doctype html>'),
    detail: 'unauthenticated request rejected by backend, API did not fall through to SPA',
  }));
}

console.log('TLS certificate validation remained enabled. No cookies, passwords, tokens, or mutations were used.');
console.log('BLOCKED without approved accounts: login, refresh rotation, logout, Set-Cookie/Cookie/Authorization forwarding, role/IDOR checks and authenticated CRUD.');
console.log('These public checks do not establish which Git commit is deployed.');
process.exitCode = failures ? 1 : 0;
