import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiClient } from './client';
import { AuthApi } from './auth';

const validToken = (subject: string) =>
  `header.${btoa(JSON.stringify({ sub: subject, exp: 4102444800 }))}.signature`;

function reply(status: number, body: unknown = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(),
    json: async () => body,
  } as Response;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Cookie authentication concurrency and session boundaries', () => {
  it('shares one cookie refresh among concurrent requests after a reload', async () => {
    const client = new ApiClient('/api/v1');
    const refresh = deferred<Response>();
    const fetchMock = vi.fn((url: string) => url.endsWith('/auth/refresh')
      ? refresh.promise
      : Promise.resolve(reply(200, { loaded: true })));
    vi.stubGlobal('fetch', fetchMock);

    const endpoints = [
      '/children', '/parents', '/services', '/appointments', '/settings',
      '/notifications', '/analytics', '/payments', '/transactions', '/reports',
    ];
    const requests = endpoints.map((endpoint) => client.get(endpoint));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    refresh.resolve(reply(200, { accessToken: validToken('restored') }));
    await expect(Promise.all(requests)).resolves.toEqual(
      endpoints.map(() => ({ loaded: true })),
    );
    expect(fetchMock.mock.calls.filter(([url]) => url.endsWith('/auth/refresh'))).toHaveLength(1);
    for (const [, init] of (fetchMock.mock.calls as unknown as [string, RequestInit][])) {
      expect(init.credentials).toBe('include');
    }
  });

  it('shares a rotated access token between tabs while holding the origin refresh lock', async () => {
    const originalBroadcastChannel = window.BroadcastChannel;
    const originalLocks = window.navigator.locks;
    const instances = new Map<string, Set<FakeBroadcastChannel>>();

    class FakeBroadcastChannel {
      onmessage: ((event: MessageEvent<unknown>) => void) | null = null;

      constructor(private readonly name: string) {
        const channels = instances.get(name) ?? new Set<FakeBroadcastChannel>();
        channels.add(this);
        instances.set(name, channels);
      }

      postMessage(data: unknown) {
        for (const channel of instances.get(this.name) ?? []) {
          if (channel !== this) queueMicrotask(() => channel.onmessage?.({ data } as MessageEvent));
        }
      }

      close() {
        instances.get(this.name)?.delete(this);
      }
    }

    const lockTails = new Map<string, Promise<void>>();
    const locks = {
      request: async <T>(name: string, _options: unknown, callback: () => Promise<T>) => {
        const previous = lockTails.get(name) ?? Promise.resolve();
        let release!: () => void;
        const gate = new Promise<void>((resolve) => { release = resolve; });
        lockTails.set(name, previous.then(() => gate));
        await previous;
        try {
          return await callback();
        } finally {
          release();
        }
      },
    };

    Object.defineProperty(window, 'BroadcastChannel', {
      configurable: true,
      value: FakeBroadcastChannel,
    });
    Object.defineProperty(window.navigator, 'locks', {
      configurable: true,
      value: locks,
    });

    try {
      const firstClient = new ApiClient('/api/v1');
      const secondClient = new ApiClient('/api/v1');
      const refresh = deferred<Response>();
      const newToken = validToken('same-clinic-user');
      const fetchMock = vi.fn((url: string) => url.endsWith('/auth/refresh')
        ? refresh.promise
        : Promise.resolve(reply(200, { url })));
      vi.stubGlobal('fetch', fetchMock);

      const firstRequest = firstClient.get('/children');
      const secondRequest = secondClient.get('/services');
      await vi.waitFor(() => {
        expect(fetchMock.mock.calls.filter(([url]) => url.endsWith('/auth/refresh'))).toHaveLength(1);
      });
      refresh.resolve(reply(200, { accessToken: newToken }));

      await expect(Promise.all([firstRequest, secondRequest])).resolves.toEqual([
        { url: '/api/v1/children' },
        { url: '/api/v1/services' },
      ]);
      expect(fetchMock.mock.calls.filter(([url]) => url.endsWith('/auth/refresh'))).toHaveLength(1);
      expect(secondClient.getToken()).toBe(newToken);

      const expiredInPeer = vi.fn();
      window.addEventListener('auth:session-expired', expiredInPeer);
      secondClient.setToken(validToken('another-account'));
      await vi.waitFor(() => expect(firstClient.getToken()).toBeNull());
      expect(expiredInPeer).toHaveBeenCalledOnce();
      window.removeEventListener('auth:session-expired', expiredInPeer);

      (firstClient as any).authChannel?.close();
      (secondClient as any).authChannel?.close();
    } finally {
      Object.defineProperty(window, 'BroadcastChannel', {
        configurable: true,
        value: originalBroadcastChannel,
      });
      Object.defineProperty(window.navigator, 'locks', {
        configurable: true,
        value: originalLocks,
      });
    }
  });

  it('reuses the rotated token when another old request returns a late 401', async () => {
    const client = new ApiClient('/api/v1');
    const oldToken = validToken('old');
    const newToken = validToken('rotated');
    client.setToken(oldToken);
    const lateResponse = deferred<Response>();
    const fetchMock = vi.fn((url: string, init: RequestInit) => {
      if (url.endsWith('/auth/refresh')) return Promise.resolve(reply(200, { accessToken: newToken }));
      const authorization = (init.headers as Record<string, string>).Authorization;
      if (authorization === `Bearer ${newToken}`) return Promise.resolve(reply(200, { loaded: true }));
      if (url.endsWith('/parents')) return lateResponse.promise;
      return Promise.resolve(reply(401, { message: 'Unauthorized' }));
    });
    vi.stubGlobal('fetch', fetchMock);

    const first = client.get('/children');
    const second = client.get('/parents');
    await expect(first).resolves.toEqual({ loaded: true });
    lateResponse.resolve(reply(401, { message: 'Unauthorized' }));
    await expect(second).resolves.toEqual({ loaded: true });
    expect(fetchMock.mock.calls.filter(([url]) => url.endsWith('/auth/refresh'))).toHaveLength(1);
  });

  it.each(['logout', 'new login'] as const)('discards an old refresh response after %s', async (transition) => {
    const client = new ApiClient('/api/v1');
    const refresh = deferred<Response>();
    vi.stubGlobal('fetch', vi.fn(() => refresh.promise));
    const pending = client.refreshAccessToken();
    if (transition === 'logout') client.invalidateSession();
    else client.setToken(validToken('new-session'));
    refresh.resolve(reply(200, { accessToken: validToken('stale-session') }));

    await expect(pending).resolves.toBeNull();
    expect(client.getToken()).toBe(transition === 'logout' ? null : validToken('new-session'));
  });

  it('settles refresh and logout cookies before allowing a subsequent login', async () => {
    const client = new ApiClient('/api/v1');
    const auth = new AuthApi(client);
    const refresh = deferred<Response>();
    const logout = deferred<Response>();
    const fetchMock = vi.fn((url: string) => {
      if (url.endsWith('/auth/refresh')) return refresh.promise;
      if (url.endsWith('/auth/logout')) return logout.promise;
      return Promise.resolve(reply(200, {
        accessToken: validToken('new-login'),
        user: { id: 'new-user', phone: '+998900000000', role: 'ADMIN' },
      }));
    });
    vi.stubGlobal('fetch', fetchMock);

    const pendingRefresh = client.refreshAccessToken();
    const pendingLogout = auth.logout();
    const pendingLogin = auth.login({ phone: '+998900000000', password: 'test-only-password' });
    expect(client.getToken()).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    refresh.resolve(reply(200, { accessToken: validToken('discarded-refresh') }));
    await pendingRefresh;
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(fetchMock.mock.calls[1][0]).toBe('/api/v1/auth/logout');
    logout.resolve(reply(204));
    await pendingLogout;
    await pendingLogin;
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      '/api/v1/auth/refresh', '/api/v1/auth/logout', '/api/v1/auth/login',
    ]);
    expect(client.getToken()).toBe(validToken('new-login'));
  });

  it('does not hide a backend logout failure as successful cookie revocation', async () => {
    const client = new ApiClient('/api/v1');
    client.setToken(validToken('owner'));
    const auth = new AuthApi(client);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply(503)));
    await expect(auth.logout()).rejects.toMatchObject({ status: 503 });
    expect(client.getToken()).toBeNull();
    await expect(client.refreshAccessToken()).resolves.toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('rejects protected data that arrives after a different session starts', async () => {
    const client = new ApiClient('/api/v1');
    client.setToken(validToken('old-owner'));
    const response = deferred<Response>();
    vi.stubGlobal('fetch', vi.fn(() => response.promise));
    const request = client.get('/reports/financial');
    client.setToken(validToken('new-parent'));
    response.resolve(reply(200, { privateReport: true }));
    await expect(request).rejects.toMatchObject({ code: 'SESSION_CHANGED', status: 401 });
  });

  it('discards refresh credentials parsed after logout even when headers arrived earlier', async () => {
    const client = new ApiClient('/api/v1');
    const body = deferred<unknown>();
    const json = vi.fn(() => body.promise);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ...reply(200), json }));
    const pending = client.refreshAccessToken();
    await vi.waitFor(() => expect(json).toHaveBeenCalledOnce());
    client.invalidateSession();
    body.resolve({ accessToken: validToken('discarded') });
    await expect(pending).resolves.toBeNull();
    expect(client.getToken()).toBeNull();
  });

  it('discards a protected response parsed after another login', async () => {
    const client = new ApiClient('/api/v1');
    client.setToken(validToken('old-owner'));
    const body = deferred<unknown>();
    const json = vi.fn(() => body.promise);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ...reply(200), json }));
    const pending = client.get('/reports/financial');
    await vi.waitFor(() => expect(json).toHaveBeenCalledOnce());
    client.setToken(validToken('new-parent'));
    body.resolve({ privateReport: true });
    await expect(pending).rejects.toMatchObject({ code: 'SESSION_CHANGED' });
  });

  it('never sends the stale bearer after a rejected proactive refresh', async () => {
    const client = new ApiClient('/api/v1');
    client.setToken(`header.${btoa(JSON.stringify({ exp: 1 }))}.signature`);
    const fetchMock = vi.fn().mockResolvedValue(reply(401, { message: 'Unauthorized' }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(client.get('/children')).rejects.toMatchObject({
      status: 401,
      message: "Sessiya tugagan. Qayta tizimga kiring.",
    });
    const protectedRequests = fetchMock.mock.calls.filter(([url]) => url.endsWith('/children'));
    expect(protectedRequests).toHaveLength(1);
    expect(protectedRequests[0][1].headers.Authorization).toBeUndefined();
  });

  it('does not rotate the cookie for forbidden requests', async () => {
    const client = new ApiClient('/api/v1');
    client.setToken(validToken('parent'));
    const fetchMock = vi.fn().mockResolvedValue(reply(403, { message: 'Forbidden resource' }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(client.get('/admins')).rejects.toMatchObject({ status: 403, message: expect.stringContaining('ruxsat') });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not retry a caller-cancelled read and reports cancellation in Uzbek', async () => {
    const client = new ApiClient('/api/v1');
    client.setToken(validToken('owner'));
    const controller = new AbortController();
    controller.abort();
    const fetchMock = vi.fn().mockRejectedValue(new DOMException('Cancelled', 'AbortError'));
    vi.stubGlobal('fetch', fetchMock);
    await expect(client.get('/children', undefined, { signal: controller.signal })).rejects.toMatchObject({
      code: 'REQUEST_ABORTED', retryable: false, message: "So'rov bekor qilindi.",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['gateway read', 'logout'],
    ['gateway read', 'new login'],
    ['network read', 'logout'],
    ['network read', 'new login'],
    ['financial serialization', 'logout'],
    ['financial serialization', 'new login'],
  ] as const)('does not replay a %s after %s during retry backoff', async (scenario, transition) => {
    vi.useFakeTimers();
    const client = new ApiClient('/api/v1');
    client.setToken(validToken('old-owner'));
    const fetchMock = vi.fn()
      .mockResolvedValue(reply(200, { loaded: true }));
    if (scenario === 'network read') fetchMock.mockRejectedValueOnce(new TypeError('Connection lost'));
    else fetchMock.mockResolvedValueOnce(reply(scenario === 'gateway read' ? 502 : 503, {
      ...(scenario === 'financial serialization' ? { code: 'SERIALIZATION_RETRY_EXHAUSTED' } : {}),
    }));
    vi.stubGlobal('fetch', fetchMock);

    const request = scenario === 'financial serialization'
      ? client.post('/payments/top-up', { parentId: 'family-a', amount: 50000, method: 'CASH', idempotencyKey: 'old-owner-operation' })
      : client.get('/reports/financial');
    const rejected = expect(request).rejects.toMatchObject({ code: 'SESSION_CHANGED', status: 401 });
    await vi.advanceTimersByTimeAsync(0);
    if (transition === 'logout') client.invalidateSession();
    else client.setToken(validToken('new-parent'));
    await vi.runAllTimersAsync();

    await rejected;
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([502, 503, 504])('never automatically replays refresh rotation after HTTP %s', async (status) => {
    const client = new ApiClient('/api/v1');
    const oldToken = validToken('owner');
    client.setToken(oldToken);
    const refresh = deferred<Response>();
    const fetchMock = vi.fn().mockReturnValueOnce(refresh.promise)
      .mockResolvedValueOnce(reply(200, { accessToken: validToken('recovered') }));
    vi.stubGlobal('fetch', fetchMock);
    const expired = vi.fn();
    window.addEventListener('auth:session-expired', expired);
    try {
      const concurrent = Promise.allSettled([client.refreshAccessToken(), client.refreshAccessToken()]);
      refresh.resolve(reply(status));
      const results = await concurrent;
      expect(results).toEqual([
        { status: 'rejected', reason: expect.objectContaining({ status, code: 'REFRESH_UNAVAILABLE' }) },
        { status: 'rejected', reason: expect.objectContaining({ status, code: 'REFRESH_UNAVAILABLE' }) },
      ]);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(client.getToken()).toBe(oldToken);
      expect(expired).not.toHaveBeenCalled();

      // Deliberate later recovery remains possible; it is not an interceptor replay.
      await expect(client.refreshAccessToken()).resolves.toBe(validToken('recovered'));
      expect(fetchMock).toHaveBeenCalledTimes(2);
    } finally {
      window.removeEventListener('auth:session-expired', expired);
    }
  });

  it.each([
    [new TypeError('Connection lost'), 'REFRESH_NETWORK_ERROR', 0],
    [new DOMException('Timed out', 'AbortError'), 'REFRESH_TIMEOUT', 504],
  ] as const)('never replays refresh when its outcome is ambiguous (%s)', async (failure, code, status) => {
    const client = new ApiClient('/api/v1');
    client.setToken(validToken('owner'));
    const fetchMock = vi.fn().mockRejectedValue(failure);
    vi.stubGlobal('fetch', fetchMock);
    await expect(client.refreshAccessToken()).rejects.toMatchObject({ code, status });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(client.getToken()).toBe(validToken('owner'));
  });

  it('does not send unauthenticated protected requests or trigger another refresh after a gateway refresh error', async () => {
    const client = new ApiClient('/api/v1');
    const fetchMock = vi.fn().mockResolvedValue(reply(502));
    vi.stubGlobal('fetch', fetchMock);
    const requests = await Promise.allSettled([
      client.get('/children'), client.get('/parents'),
      client.post('/payments/top-up', { parentId: 'family-a', amount: 50000, method: 'CASH', idempotencyKey: 'test-only' }),
    ]);
    for (const result of requests) expect(result).toMatchObject({ status: 'rejected', reason: { code: 'REFRESH_UNAVAILABLE' } });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/auth/refresh');
  });

  it('does not send a second login request while a different login is pending', async () => {
    const client = new ApiClient('/api/v1');
    const auth = new AuthApi(client);
    const response = deferred<Response>();
    const fetchMock = vi.fn().mockReturnValue(response.promise);
    vi.stubGlobal('fetch', fetchMock);
    const first = auth.login({ phone: '+998900000001', password: 'test-only-password' });
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await expect(auth.login({ phone: '+998900000002', password: 'test-only-password' })).rejects.toMatchObject({ code: 'LOGIN_IN_PROGRESS' });
    response.resolve(reply(200, { accessToken: validToken('first'), user: { id: 'first', role: 'ADMIN' } }));
    await expect(first).resolves.toMatchObject({ user: { id: 'first' } });
    expect(client.getToken()).toBe(validToken('first'));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('settles a late login cookie before logout revokes it without restoring the user', async () => {
    const client = new ApiClient('/api/v1');
    const auth = new AuthApi(client);
    const response = deferred<Response>();
    const fetchMock = vi.fn((url: string) => url.endsWith('/auth/login') ? response.promise : Promise.resolve(reply(204)));
    vi.stubGlobal('fetch', fetchMock);
    const pendingLogin = auth.login({ phone: '+998900000001', password: 'test-only-password' });
    const rejected = expect(pendingLogin).rejects.toMatchObject({ code: 'SESSION_CHANGED' });
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const logout = auth.logout();
    await Promise.resolve();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    response.resolve(reply(200, { accessToken: validToken('late-login'), user: { id: 'late-login', role: 'ADMIN' } }));
    await Promise.all([rejected, logout]);
    expect(client.getToken()).toBeNull();
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/v1/auth/login', '/api/v1/auth/logout']);
  });

  it('does not send a waiting login when logout changed the session during its refresh wait', async () => {
    const client = new ApiClient('/api/v1');
    const auth = new AuthApi(client);
    const refresh = deferred<Response>();
    const fetchMock = vi.fn((url: string) => url.endsWith('/auth/refresh') ? refresh.promise : Promise.resolve(reply(204)));
    vi.stubGlobal('fetch', fetchMock);
    const pendingRefresh = client.refreshAccessToken();
    const pendingLogin = auth.login({ phone: '+998900000001', password: 'test-only-password' });
    const rejected = expect(pendingLogin).rejects.toMatchObject({ code: 'SESSION_CHANGED' });
    const logout = auth.logout();
    refresh.resolve(reply(200, { accessToken: validToken('stale') }));
    await Promise.all([pendingRefresh, logout, rejected]);
    expect(client.getToken()).toBeNull();
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/v1/auth/refresh', '/api/v1/auth/logout']);
  });

  it('does not block a deliberate login because a pending refresh failed to reach the server', async () => {
    const client = new ApiClient('/api/v1');
    const auth = new AuthApi(client);
    const refresh = deferred<Response>();
    const fetchMock = vi.fn((url: string) => url.endsWith('/auth/refresh') ? refresh.promise : Promise.resolve(reply(200, {
      accessToken: validToken('new-login'), user: { id: 'new-login', role: 'ADMIN' },
    })));
    vi.stubGlobal('fetch', fetchMock);
    const pendingRefresh = expect(client.refreshAccessToken()).rejects.toMatchObject({ code: 'REFRESH_NETWORK_ERROR' });
    const pendingLogin = auth.login({ phone: '+998900000001', password: 'test-only-password' });
    refresh.reject(new TypeError('Connection lost'));
    await pendingRefresh;
    await expect(pendingLogin).resolves.toMatchObject({ user: { id: 'new-login' } });
    expect(client.getToken()).toBe(validToken('new-login'));
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/v1/auth/refresh', '/api/v1/auth/login']);
  });
});
