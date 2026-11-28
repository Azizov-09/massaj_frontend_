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
  it('accepts an explicit HTTPS API base and rejects credentials/query/path mistakes', () => {
    expect(() => validateReleaseConfig({ ...valid, VITE_API_URL: 'https://backend.invalid/api/v1' })).not.toThrow();
    for (const VITE_API_URL of ['https://user:pass@backend.invalid/api/v1', 'https://backend.invalid/api/v1?token=x', 'https://backend.invalid/']) {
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
  it('blocks every production API method before filesystem and SPA routing', () => {
    const config = JSON.parse(readFileSync(`${process.cwd()}/vercel.json`, 'utf8'));
    const gate = config.routes[0];
    for (const path of ['/api', '/api/', '/api/v1/auth/login', '/api/v1/payments/top-up']) {
      expect(new RegExp(`^${gate.src}$`).test(path)).toBe(true);
    }
    expect(gate.status).toBe(503);
    expect(gate.methods).toBeUndefined();
    expect(gate.dest).toBeUndefined();
    expect(gate.headers['Cache-Control']).toBe('no-store');
    expect(config.routes[1]).toEqual({ handle: 'filesystem' });
    expect(config.routes[2]).toEqual({ src: '/.*', dest: '/index.html' });
    expect(JSON.stringify(config)).not.toContain('http://');
  });
});
