import { describe, expect, it, vi } from 'vitest';
import { ApiError } from './client';
import { ServicesApi } from './services';

describe('ServicesApi list response validation', () => {
  it('accepts an explicitly empty service list', async () => {
    const client = { get: vi.fn().mockResolvedValue({ data: [] }) };
    const services = new ServicesApi(client as never);

    await expect(services.getAll()).resolves.toEqual([]);
  });

  it('reports a malformed response instead of treating it as an empty list', async () => {
    const client = { get: vi.fn().mockResolvedValue({ data: null }) };
    const services = new ServicesApi(client as never);

    await expect(services.getAll()).rejects.toMatchObject({
      name: 'ApiError',
      status: 502,
      code: 'INVALID_SERVICE_LIST',
    } satisfies Partial<ApiError>);
  });
});
