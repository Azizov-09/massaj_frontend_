import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateReleaseConfig } from './release-config';

const example = readFileSync(`${process.cwd()}/.env.example`, 'utf8');
const contract = example.split(/\r?\n/).find((line) => line.startsWith('VITE_CLINIC_WORKFLOW_CONTRACT='))?.split('=').slice(1).join('=') ?? '';
const valid = { VITE_API_URL: '/api/v1', VITE_CLINIC_WORKFLOW_CONTRACT: contract };

describe('release safety gates', () => {
  it('accepts the documented workflow and relative API without altering local development', () => {
    expect(() => validateReleaseConfig(valid)).not.toThrow();
  });
  it('rejects HTTP and missing API configuration', () => {
    for (const VITE_API_URL of [undefined, 'http://backend.invalid/api/v1', '//backend.invalid/api/v1']) {
      expect(() => validateReleaseConfig({ ...valid, VITE_API_URL })).toThrow();
    }
  });
  it('requires same-origin production cookies and rejects direct backend or malformed API bases', () => {
    for (const VITE_API_URL of ['https://209.97.191.118/api/v1', 'https://backend.invalid/api/v1', '/api/v1/', '/api/v1/api/v1', 'https://user:pass@backend.invalid/api/v1', 'https://backend.invalid/api/v1?token=x', 'https://backend.invalid/']) {
      expect(() => validateReleaseConfig({ ...valid, VITE_API_URL })).toThrow();
    }
  });
  it('rejects absent, malformed, disabled and incomplete workflow contracts', () => {
    for (const VITE_CLINIC_WORKFLOW_CONTRACT of [undefined, '{', 'null', '{}',
      JSON.stringify({ ...JSON.parse(contract), atomicAttendanceBilling: false }),
      JSON.stringify({ ...JSON.parse(contract), topUp: undefined }),
      JSON.stringify({ ...JSON.parse(contract), myTransactions: undefined })]) {
      expect(() => validateReleaseConfig({ ...valid, VITE_CLINIC_WORKFLOW_CONTRACT })).toThrow();
    }
  });
  it('rewrites production /api traffic over HTTPS to the VPS before the SPA fallback', () => {
    const config = JSON.parse(readFileSync(`${process.cwd()}/vercel.json`, 'utf8'));
    const apiRewrite = config.rewrites[0];
    const spaFallback = config.rewrites[1];
    expect(apiRewrite).toEqual({
      source: '/api/:path*',
      destination: 'https://209.97.191.118/api/:path*',
    });
    expect(spaFallback.destination).toBe('/index.html');
    const spaRegex = new RegExp(`^${spaFallback.source}$`);
    for (const apiPath of ['/api', '/api/', '/api/v1/health', '/api/v1/auth/login', '/api/v1/payments/top-up']) {
      expect(spaRegex.test(apiPath)).toBe(false);
    }
    for (const appPath of ['/', '/login', '/dashboard', '/dashboard/admin/clients', '/dashboard/parent/profile', '/parents']) {
      expect(spaRegex.test(appPath)).toBe(true);
    }
    const apiHeaders = config.headers.find((h: { source: string }) => h.source === '/api/:path*')?.headers ?? [];
    expect(apiHeaders).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: 'x-vercel-enable-rewrite-caching', value: '0' }),
        expect.objectContaining({ key: 'CDN-Cache-Control', value: 'no-store' }),
      ]),
    );
    const raw = JSON.stringify(config);
    expect(raw).not.toContain('http://');
    expect(raw).not.toContain('104.248.29.65');
    expect(raw).not.toContain('onrender.com');
  });
});
