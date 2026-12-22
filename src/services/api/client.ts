

export class ApiError extends Error {
  public status: number;
  public code?: string;
  public requestId?: string;
  public retryable: boolean;
  public data?: unknown;

  constructor(
    message: string,
    status: number,
    data?: unknown,
    meta?: { code?: string; requestId?: string; retryable?: boolean },
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
    const rawData =
      data && typeof data === 'object'
        ? (data as { code?: unknown; requestId?: unknown; retryable?: unknown })
        : undefined;
    this.code =
      meta?.code ?? (typeof rawData?.code === 'string' ? rawData.code : undefined);
    this.requestId =
      meta?.requestId ??
      (typeof rawData?.requestId === 'string' ? rawData.requestId : undefined);
    this.retryable =
      meta?.retryable ??
      Boolean(
        rawData?.retryable ||
          (status === 503 && this.code === 'SERIALIZATION_RETRY_EXHAUSTED'),
      );
  }
}

export function formatApiErrorMessage(error: unknown): string {
  if (!error) return "Noma'lum xatolik yuz berdi.";
  if (error instanceof ApiError) {
    if (error.status === 401 && error.message.trim()) {
      return error.message;
    }

    const friendlyCodeMessages: Record<string, string> = {
      VALIDATION_ERROR: "Kiritilgan ma'lumotlar noto'g'ri. Maydonlarni tekshiring.",
      INVALID_DATE: "Sana noto'g'ri yoki mavjud emas.",
      INVALID_TIME: "Vaqt noto'g'ri formatda kiritilgan.",
      INVALID_DATE_RANGE: "Boshlanish sanasi tugash sanasidan keyin bo'lishi mumkin emas.",
      INVALID_TIMEZONE: "Vaqt mintaqasi sozlamasini tekshiring.",
      INVALID_WORKING_DAYS: "Kamida bitta to'g'ri ish kuni tanlang.",
      DUPLICATE_WORKING_DAYS: "Bir xil ish kunlari bir necha marta tanlangan.",
      MAX_ASSIGNMENT_SESSIONS_EXCEEDED: "Seanslar soni ruxsat etilgan limitdan oshdi.",
      IDEMPOTENCY_KEY_REQUIRED: "Amal identifikatori yetishmayapti. Sahifani yangilab qayta urinib ko'ring.",
      IDEMPOTENCY_KEY_CONFLICT: "Bu operatsiya allaqachon boshqa ma'lumot bilan yuborilgan.",
      IDEMPOTENCY_IN_PROGRESS: "Xuddi shu amal bajarilmoqda. Qayta bosishni kuting.",
      OWNER_SPECIALIST_LINK_REQUIRED:
        "Markaz egasi faol mutaxassis profiliga bog'lanmagan. Avval mutaxassis profilini bog'lang, so'ng xizmatni biriktiring.",
      CHILD_NOT_FOUND: "Bola topilmadi. Ro'yxatni yangilang.",
      CHILD_NOT_ACTIVE: "Bola faol holatda emas.",
      PARENT_NOT_FOUND: "Ota-ona topilmadi. Ro'yxatni yangilang.",
      SERVICE_NOT_FOUND: "Xizmat topilmadi. Ro'yxatni yangilang.",
      SERVICE_NOT_ACTIVE: "Xizmat arxivlangan yoki faol emas.",
      SPECIALIST_NOT_ACTIVE: "Mutaxassis profili faol emas.",
      BILLING_PARENT_MISSING:
        "Bu bola uchun to'lov hisob egasi topilmadi. Bola kartasida ota-onani tekshiring.",
      BILLING_PARENT_AMBIGUOUS:
        "Bu bola uchun bir nechta ota-ona hisob egasi aniqlangan. Markaz ma'muri bilan tekshiring.",
      BILLING_PARENT_INACTIVE:
        "Bolangizning ota-onasi hisobining holati faol emas. Avval ota-ona hisobini faollashtiring.",
      ASSIGNMENT_NOT_FOUND: "Xizmat biriktirmasi topilmadi.",
      ASSIGNMENT_NOT_ACTIVE:
        "Xizmat biriktirmasi faol emas yoki seanslari tugagan.",
      ASSIGNMENT_ARCHIVED: "Xizmat biriktirmasi arxivlangan.",
      ASSIGNMENT_CHILD_MISMATCH: "Bu xizmat biriktirmasi tanlangan bolaga tegishli emas.",
      ASSIGNMENT_COMPLETED_EXCEEDED:
        "Biriktirilgan xizmatdagi barcha seanslar bajarilgan.",
      ASSIGNMENT_CAPACITY_EXCEEDED:
        "Biriktirilgan xizmat uchun seanslar limiti tugagan.",
      ASSIGNMENT_REQUIRED: "Avval xizmatni bolaga biriktiring.",
      APPOINTMENT_NOT_FOUND: "Qabul topilmadi.",
      APPOINTMENT_CANCELLED: "Bu qabul bekor qilingan.",
      SCHEDULE_CONFLICT: "Tanlangan vaqt band. Boshqa vaqtni tanlang.",
      SPECIALIST_TIME_CONFLICT: "Mutaxassis bu vaqtga boshqa qabul olgan.",
      CHILD_TIME_CONFLICT: "Bola bu vaqtga boshqa qabul band qilgan.",
      RESCHEDULE_ALREADY_EXISTS: "Bu qabul uchun ko'chirish allaqachon yaratilgan.",
      RESCHEDULE_MISMATCH: "Ko'chirish ma'lumotlari tanlangan qabulga mos emas.",
      CANNOT_RESCHEDULE_COMPLETED: "Bajarilgan qabulni boshqa kunga ko'chirib bo'lmaydi.",
      CANNOT_RESCHEDULE_CANCELLED: "Bekor qilingan qabulni ko'chirib bo'lmaydi.",
      CANNOT_RESCHEDULE_IN_PROGRESS: "Davom etayotgan qabulni ko'chirib bo'lmaydi.",
      LEGACY_APPOINTMENT_PATCH_RETIRED: "Eski qabul yangilash usuli endi qo'llab-quvvatlanmaydi.",
      LEGACY_ATTENDANCE_RETIRED: "Eski davomat usuli endi qo'llab-quvvatlanmaydi.",
      LEGACY_CHARGES_RETIRED: "Eski xizmat haqi usuli endi qo'llab-quvvatlanmaydi.",
      LEGACY_CHARGE_EXISTS: "Bu qabul uchun eski to'lov yozuvi mavjud.",
      PRICE_SNAPSHOT_MISSING: "Qabul narxi tasdiqlanmadi. Sahifani yangilang.",
      VERSION_CONFLICT: "Ma'lumot boshqa foydalanuvchi tomonidan o'zgartirilgan. Sahifani yangilab qayta urinib ko'ring.",
      ATTENDANCE_ALREADY_COMMITTED:
        "Davomat allaqachon tasdiqlangan.",
      ABSENT_ALREADY_RESCHEDULED:
        "Bu qabul boshqa kunga ko'chirilgan.",
      BILLING_STATE_MISSING: "Qabul hisob holati topilmadi.",
      BILLING_STATE_INCONSISTENT: "Qabul hisob holatida nomuvofiqlik aniqlandi.",
      SERIALIZATION_RETRY_EXHAUSTED: "Bir vaqtning o'zida juda ko'p amal bajarildi. Biroz kutib qayta urinib ko'ring.",
      SERVICE_UNAVAILABLE: "Xizmat vaqtincha ishlamayapti.",
      PAYMENT_NOT_FOUND: "To'lov topilmadi.",
      INVALID_AMOUNT: "To'lov summasi noto'g'ri.",
      REFUND_LIMIT_EXCEEDED: "Qaytarish summasi mumkin bo'lgan limitdan oshdi.",
      UNAUTHORIZED: "Sessiya tugagan. Qayta tizimga kiring.",
      FORBIDDEN: "Bu amalni bajarish uchun ruxsat yo'q.",
      NOT_FOUND: "So'ralgan ma'lumot topilmadi.",
      CONFLICT: "Ma'lumotlar o'rtasida ziddiyat aniqlandi.",
      BAD_REQUEST: "Yuborilgan ma'lumotlarda xato bor.",
      GONE: "Bu ma'lumot yoki amal endi mavjud emas.",
      DATABASE_CONSTRAINT_CONFLICT: "Ma'lumot boshqa yozuv bilan ziddiyatda.",
      INTERNAL_ERROR: "Serverda vaqtinchalik xatolik yuz berdi.",
      REFRESH_UNAVAILABLE: "Sessiyani tekshirib bo'lmadi. Ulanishni tekshirib qayta urinib ko'ring.",
      REFRESH_NETWORK_ERROR: "Sessiyani tekshirishda internet aloqasi uzildi.",
      REFRESH_TIMEOUT: "Sessiyani tekshirish vaqti tugadi.",
      INVALID_REFRESH_RESPONSE: "Server sessiya javobini tasdiqlay olmadi.",
      INVALID_SERVICE_LIST: "Xizmatlar ro'yxati serverdan to'liq kelmadi.",
      SESSION_CHANGED: "Sessiya o'zgardi. Sahifani yangilab qayta kiring.",
      REQUEST_TIMEOUT: "Server javob bermadi. Qayta urinib ko'ring.",
      REQUEST_ABORTED: "Amal bekor qilindi.",
      LOGIN_IN_PROGRESS: "Tizimga kirish allaqachon davom etmoqda.",
    };
    return (error.code && friendlyCodeMessages[error.code]) || error.message;
  }
  if (error instanceof Error) return error.message;
  return String(error);
}

export type ApiConflictField = 'phone' | 'email';

/**
 * Resolve the field responsible for a backend conflict without guessing that
 * every HTTP 409 belongs to the phone input. NestJS errors can arrive as a
 * field name, an array of validation messages, or a nested details object.
 */
export function getApiConflictField(error: unknown): ApiConflictField | null {
  const err = error as { message?: unknown; data?: any } | null | undefined;
  const explicitField =
    err?.data?.field ||
    err?.data?.property ||
    err?.data?.details?.field ||
    err?.data?.error?.field;

  if (typeof explicitField === 'string') {
    const normalizedField = explicitField.toLowerCase();
    if (normalizedField.includes('email')) return 'email';
    if (normalizedField.includes('phone') || normalizedField.includes('telefon')) return 'phone';
  }

  const messageParts = [err?.message, err?.data?.message, err?.data?.error, err?.data?.details]
    .flatMap(value => Array.isArray(value) ? value : [value])
    .filter(value => value !== undefined && value !== null)
    .map(value => typeof value === 'string' ? value : JSON.stringify(value));
  const message = messageParts.join(' ').toLowerCase();

  if (message.includes('email')) return 'email';
  if (message.includes('phone') || message.includes('telefon')) return 'phone';
  return null;
}

function resolveDefaultBaseUrl(): string {
  const isTest =
    (typeof process !== 'undefined' && process.env?.NODE_ENV === 'test') ||
    (import.meta as any).env?.MODE === 'test' ||
    Boolean((import.meta as any).env?.VITEST);

  const envUrl = (import.meta as any).env?.VITE_API_URL;

  if (isTest) {
    if (envUrl && (envUrl.startsWith('http://') || envUrl.startsWith('https://'))) {
      return envUrl;
    }
    return 'http://localhost:3000/api/v1';
  }

  const isBrowser =
    typeof window !== 'undefined' &&
    typeof window.document !== 'undefined' &&
    Boolean(window.location?.origin);

  // Production uses the same-origin API proxy so HttpOnly session cookies stay first-party.
  if (isBrowser && window.location.protocol === 'https:') {
    if (envUrl && envUrl.startsWith('https://')) {
      return envUrl;
    }
    return `${window.location.origin}/api/v1`;
  }

  if (envUrl) {
    if (envUrl.startsWith('http://') || envUrl.startsWith('https://')) {
      return envUrl;
    }
    if (isBrowser) {
      return `${window.location.origin}${envUrl.startsWith('/') ? '' : '/'}${envUrl}`;
    }
    return `http://localhost:3000${envUrl.startsWith('/') ? '' : '/'}${envUrl}`;
  }

  if (isBrowser) {
    return `${window.location.origin}/api/v1`;
  }

  return '/api/v1';
}

const BASE_URL = resolveDefaultBaseUrl();
const DEFAULT_TIMEOUT_MS = 45_000;

function isTestRuntimeEnv(): boolean {
  return (
    (typeof process !== 'undefined' && process.env?.NODE_ENV === 'test') ||
    Boolean((import.meta as unknown as { env?: { VITEST?: unknown } }).env?.VITEST)
  );
}

export interface RequestOptions extends RequestInit {
  _retry?: boolean;
  _serializationRetryCount?: number;
  _coldStartRetryCount?: number;
  timeoutMs?: number;
}

export class ApiClient {
  private token: string | null = null;
  private baseUrl: string;
  private refreshPromise: Promise<string | null> | null = null;
  private sessionVersion = 0;
  private refreshAllowed = true;
  private readonly authChannel: BroadcastChannel | null;
  private readonly tokenRefreshWaiters = new Set<() => void>();
  private lastPeerRefreshStartedAt = 0;
  private readonly authChannelId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random()}`;

  constructor(baseUrl: string = BASE_URL) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.purgeLegacyTokenStorage();
    this.authChannel = this.createAuthChannel();
  }

  private createAuthChannel(): BroadcastChannel | null {
    if (typeof window === 'undefined' || typeof window.BroadcastChannel !== 'function') {
      return null;
    }

    try {
      const channel = new window.BroadcastChannel(`massaj-crm-auth:${this.baseUrl}`);
      channel.onmessage = (event: MessageEvent<unknown>) => {
        this.handleAuthChannelMessage(event.data);
      };
      return channel;
    } catch {
      return null;
    }
  }

  private broadcastAuthMessage(message: { type: 'session-changed' | 'session-expired' | 'refresh-started' | 'token-refreshed'; token?: string }): void {
    this.authChannel?.postMessage({ ...message, source: this.authChannelId });
  }

  private handleAuthChannelMessage(value: unknown): void {
    if (!value || typeof value !== 'object') return;
    const message = value as { source?: unknown; type?: unknown; token?: unknown };
    if (message.source === this.authChannelId) return;

    if (message.type === 'session-changed' || message.type === 'session-expired') {
      this.clearSession(false);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('auth:session-expired'));
      }
      return;
    }

    if (message.type === 'refresh-started') {
      this.lastPeerRefreshStartedAt = Date.now();
      for (const wake of this.tokenRefreshWaiters) wake();
      return;
    }

    if (message.type !== 'token-refreshed' || typeof message.token !== 'string' || !this.refreshAllowed) {
      return;
    }

    const currentSubject = this.getTokenSubject(this.token);
    const refreshedSubject = this.getTokenSubject(message.token);
    if (currentSubject && refreshedSubject && currentSubject !== refreshedSubject) {
      this.clearSession(false);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('auth:session-expired'));
      }
      return;
    }

    this.token = message.token;
    for (const wake of this.tokenRefreshWaiters) wake();
  }

  private getTokenSubject(token: string | null): string | null {
    if (!token) return null;
    try {
      const payload = token.split('.')[1];
      if (!payload) return null;
      const decoded = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
      const subject = decoded?.sub ?? decoded?.userId ?? decoded?.id;
      return typeof subject === 'string' ? subject : null;
    } catch {
      return null;
    }
  }

  private clearSession(broadcast: boolean): void {
    const hadSession = this.refreshAllowed || this.token !== null;
    this.sessionVersion += 1;
    this.token = null;
    this.refreshAllowed = false;
    this.purgeLegacyTokenStorage();
    for (const wake of this.tokenRefreshWaiters) wake();
    if (broadcast && hadSession) {
      this.broadcastAuthMessage({ type: 'session-expired' });
    }
  }

  private purgeLegacyTokenStorage() {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage?.removeItem('access_token');
      window.localStorage?.removeItem('refresh_token');
      window.sessionStorage?.removeItem('access_token');
      window.sessionStorage?.removeItem('refresh_token');
    } catch {
      /* Ignore storage access restrictions */
    }
  }

  public setToken(token: string | null) {
    if (!token) {
      this.clearSession(true);
      return;
    }
    this.sessionVersion += 1;
    this.token = token;
    this.refreshAllowed = true;
    this.broadcastAuthMessage({ type: 'session-changed' });
  }

  public getToken(): string | null {
    return this.token;
  }

  public getSessionVersion(): number {
    return this.sessionVersion;
  }

  public invalidateSession(): void {
    this.clearSession(true);
  }

  public async waitForPendingRefresh(): Promise<void> {
    // Logout/login must wait for cookie rotation to settle, even when the
    // refresh response was lost. Its error must not prevent cookie revocation.
    await this.refreshPromise?.catch(() => undefined);
  }

  public setInMemoryRefreshToken(_token: string | null) {
    this.setRefreshToken(null);
  }

  public getInMemoryRefreshToken(): string | null {
    return null;
  }

  public setRefreshToken(_token: string | null) {
    // Refresh tokens live exclusively in HttpOnly cookies; purge any legacy JS token keys.
    this.purgeLegacyTokenStorage();
  }

  public getRefreshToken(): string | null {
    return null;
  }

  private isTokenExpired(token: string | null): boolean {
    if (!token) return true;
    try {
      const parts = token.split('.');
      if (parts.length < 2) return true;
      const base64Url = parts[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const jsonPayload = decodeURIComponent(
        atob(base64)
          .split('')
          .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      );
      const payload = JSON.parse(jsonPayload);
      if (!payload.exp) return false;
      return Date.now() >= (payload.exp * 1000 - 30000);
    } catch {
      return true;
    }
  }

  private async fetchWithTimeout(
    url: string,
    init: RequestInit,
    timeoutMs: number = DEFAULT_TIMEOUT_MS,
  ): Promise<Response> {
    if (typeof AbortController === 'undefined' || timeoutMs <= 0) {
      return fetch(url, init);
    }
    const controller = new AbortController();
    const outerSignal = init.signal;
    const onOuterAbort = () => controller.abort();
    if (outerSignal) {
      if (outerSignal.aborted) {
        controller.abort();
      } else {
        outerSignal.addEventListener('abort', onOuterAbort, { once: true });
      }
    }
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
      if (outerSignal) {
        outerSignal.removeEventListener('abort', onOuterAbort);
      }
    }
  }

  public async refreshAccessToken(): Promise<string | null> {
    if (!this.refreshAllowed) return null;
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    const sessionVersion = this.sessionVersion;
    const startingToken = this.token;
    this.broadcastAuthMessage({ type: 'refresh-started' });
    this.refreshPromise = this.withRefreshLock(async () => {
      if (this.sessionVersion !== sessionVersion || !this.refreshAllowed) return null;
      if (
        this.authChannel &&
        Date.now() - this.lastPeerRefreshStartedAt <= 200
      ) {
        await this.waitForCrossTabRefresh(startingToken, sessionVersion);
      }
      if (this.sessionVersion !== sessionVersion || !this.refreshAllowed) return null;
      // A different tab may have completed the rotation while this request was
      // waiting for the origin-wide Web Lock. Reuse its access token.
      if (this.token && this.token !== startingToken && !this.isTokenExpired(this.token)) {
        return this.token;
      }

      return this.refreshFromServer(sessionVersion);
    }).finally(() => {
      this.refreshPromise = null;
    });

    return this.refreshPromise;
  }

  private async waitForCrossTabRefresh(
    startingToken: string | null,
    sessionVersion: number,
  ): Promise<void> {
    if (
      !this.authChannel ||
      this.sessionVersion !== sessionVersion ||
      Date.now() - this.lastPeerRefreshStartedAt > 200
    ) return;
    if (this.token && this.token !== startingToken && !this.isTokenExpired(this.token)) return;

    await new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.tokenRefreshWaiters.delete(checkForToken);
        resolve();
      };
      const checkForToken = () => {
        if (
          this.sessionVersion !== sessionVersion ||
          !this.refreshAllowed ||
          (this.token && this.token !== startingToken && !this.isTokenExpired(this.token))
        ) {
          finish();
        }
      };
      const timer = setTimeout(finish, 50);
      this.tokenRefreshWaiters.add(checkForToken);
    });
  }

  private async withRefreshLock<T>(operation: () => Promise<T>): Promise<T> {
    if (typeof window === 'undefined' || !window.navigator.locks) return operation();
    return window.navigator.locks.request(`massaj-crm:refresh:${this.baseUrl}`, { mode: 'exclusive' }, operation);
  }

  private async refreshFromServer(sessionVersion: number): Promise<string | null> {
    const refreshUrl = this.buildUrl('/auth/refresh');
    try {
      // Refresh rotates a credential. A gateway/network failure cannot prove
      // that rotation did not commit, so never replay this POST automatically.
      const res = await this.fetchWithTimeout(refreshUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        credentials: 'include', // Send HttpOnly refresh_token cookie
        body: JSON.stringify({}),
      });

      // A late refresh must never resurrect logout or replace another login.
      if (this.sessionVersion !== sessionVersion) return null;

      if (res.ok) {
        const data = await res.json();
        if (this.sessionVersion !== sessionVersion) return null;
        const newAccess = data?.accessToken || data?.data?.accessToken || data?.token;
        if (typeof newAccess === 'string' && newAccess) {
          this.token = newAccess;
          this.broadcastAuthMessage({ type: 'token-refreshed', token: newAccess });
          return newAccess;
        }
        throw new ApiError("Sessiya javobi serverdan tasdiqlanmadi. Qayta tizimga kiring.", 502, undefined, { code: 'INVALID_REFRESH_RESPONSE' });
      }

      if (res.status === 401 || res.status === 403) {
        // Token refresh rejected or expired: cleanly terminate session.
        this.token = null;
        this.refreshAllowed = false;
        this.setRefreshToken(null);
        for (const wake of this.tokenRefreshWaiters) wake();
        this.broadcastAuthMessage({ type: 'session-expired' });
        if (typeof window !== 'undefined' && !window.location.pathname.includes('/login')) {
          window.dispatchEvent(new CustomEvent('auth:session-expired'));
        }
        return null;
      }

      throw new ApiError("Sessiyani tekshirib bo'lmadi. Birozdan so'ng qayta tekshiring yoki tizimga qayta kiring.", res.status, undefined, { code: 'REFRESH_UNAVAILABLE' });
    } catch (error) {
      if (this.sessionVersion !== sessionVersion) return null;
      if (error instanceof ApiError) throw error;
      const timedOut = Boolean(error && typeof error === 'object' && 'name' in error && error.name === 'AbortError');
      throw new ApiError(
        timedOut
          ? "Sessiyani tekshirish vaqti tugadi. Qayta tekshiring yoki tizimga qayta kiring."
          : "Sessiyani tekshirishda ulanish uzildi. Internetni tekshirib qayta urining.",
        timedOut ? 504 : 0,
        undefined,
        { code: timedOut ? 'REFRESH_TIMEOUT' : 'REFRESH_NETWORK_ERROR' },
      );
    }
  }

  public getBaseUrl(): string {
    return this.baseUrl;
  }

  private buildUrl(endpoint: string, params?: Record<string, any>): string {
    const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    let url = `${this.baseUrl}${cleanEndpoint}`;

    if (params && Object.keys(params).length > 0) {
      const searchParams = new URLSearchParams();
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== null && value !== '') {
          searchParams.append(key, String(value));
        }
      }
      const qs = searchParams.toString();
      if (qs) {
        url += (url.includes('?') ? '&' : '?') + qs;
      }
    }

    return url;
  }

  public async request<T>(
    endpoint: string,
    options: RequestOptions = {},
    params?: Record<string, any>
  ): Promise<T> {
    const sessionVersion = this.sessionVersion;
    const isAuthPath =
      endpoint.includes('/auth/login') ||
      endpoint.includes('/auth/refresh') ||
      endpoint.includes('/auth/logout');

    // Proactively verify token expiration BEFORE firing protected request
    let token = this.getToken();
    if (!isAuthPath && !options._retry && (!token || this.isTokenExpired(token))) {
      await this.refreshAccessToken();
      token = this.getToken();
    }
    if (this.sessionVersion !== sessionVersion) {
      throw new ApiError("Sessiya o'zgardi. Sahifani yangilab qayta urining.", 401, undefined, { code: 'SESSION_CHANGED' });
    }

    const url = this.buildUrl(endpoint, params);

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...((options.headers as Record<string, string>) || {}),
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const method = (options.method ?? 'GET').toUpperCase();
    const isSafeGet = method === 'GET' && !isAuthPath;
    const coldRetryCount = options._coldStartRetryCount ?? 0;
    const isTestRuntime = isTestRuntimeEnv();

    try {
      const { timeoutMs, _retry, _serializationRetryCount, _coldStartRetryCount, ...fetchInit } = options;
      const response = await this.fetchWithTimeout(
        url,
        {
          ...fetchInit,
          headers,
          credentials: 'include', // for HttpOnly refresh cookie from NestJS backend
        },
        timeoutMs,
      );

      if (this.sessionVersion !== sessionVersion) {
        throw new ApiError("Sessiya o'zgardi. Natijani qayta yuklab tekshiring.", 401, undefined, { code: 'SESSION_CHANGED' });
      }

      if (!response.ok) {
        // Automatic 401 retry interceptor with single-flight refresh
        if (response.status === 401) {
          if (!isAuthPath && !options._retry) {
            // Another request may already have rotated the token while this
            // response was in flight; reuse it instead of rotating twice.
            const currentToken = this.getToken();
            const newToken = currentToken && currentToken !== token
              ? currentToken
              : await this.refreshAccessToken();
            if (this.sessionVersion !== sessionVersion) {
              throw new ApiError("Sessiya o'zgardi. Qayta tizimga kiring.", 401, undefined, { code: 'SESSION_CHANGED' });
            }
            if (newToken) {
              return this.request<T>(endpoint, { ...options, _retry: true }, params);
            }
          }
        }

        let errData: any;
        try {
          errData = await response.json();
        } catch {
          errData = { message: response.statusText };
        }
        if (this.sessionVersion !== sessionVersion) {
          throw new ApiError("Sessiya o'zgardi. Qayta tizimga kiring.", 401, undefined, { code: 'SESSION_CHANGED' });
        }

        const headerRequestId =
          typeof response.headers?.get === 'function'
            ? (response.headers.get('x-request-id') ?? undefined)
            : undefined;
        const backendCode =
          typeof errData?.code === 'string' ? errData.code : undefined;
        const requestId =
          typeof errData?.requestId === 'string'
            ? errData.requestId
            : headerRequestId;

        const retryCount = options._serializationRetryCount ?? 0;
        const isSerializationRetry =
          response.status === 503 &&
          backendCode === 'SERIALIZATION_RETRY_EXHAUSTED';
        if (isSerializationRetry && retryCount < 3) {
          const baseDelay = isTestRuntime ? 10 : 180 * Math.pow(2, retryCount);
          const jitter = Math.floor(Math.random() * (isTestRuntime ? 10 : 120));
          await new Promise((resolve) => setTimeout(resolve, baseDelay + jitter));
          if (this.sessionVersion !== sessionVersion) {
            throw new ApiError("Sessiya o'zgardi. Natijani qayta yuklab tekshiring.", 401, undefined, { code: 'SESSION_CHANGED' });
          }
          return this.request<T>(
            endpoint,
            {
              ...options,
              _serializationRetryCount: retryCount + 1,
            },
            params,
          );
        }

        if (
          isSafeGet &&
          !isSerializationRetry &&
          [502, 503, 504].includes(response.status) &&
          coldRetryCount < 2
        ) {
          await new Promise((resolve) =>
            setTimeout(resolve, isTestRuntime ? 10 : 1200 * (coldRetryCount + 1)),
          );
          if (this.sessionVersion !== sessionVersion) {
            throw new ApiError("Sessiya o'zgardi. Natijani qayta yuklab tekshiring.", 401, undefined, { code: 'SESSION_CHANGED' });
          }
          return this.request<T>(
            endpoint,
            {
              ...options,
              _coldStartRetryCount: coldRetryCount + 1,
            },
            params,
          );
        }

        const friendlyErrors: Record<number, string> = {
          400: "Kiritilgan ma'lumotlar noto'g'ri. Iltimos, tekshirib qaytadan kiriting.",
          401: endpoint.includes('/auth/login')
            ? "Telefon raqami yoki parol noto'g'ri."
            : "Sessiya tugagan. Qayta tizimga kiring.",
          403: "Kirish taqiqlangan. Sizda bu amalni bajarish uchun ruxsat yo'q.",
          404: "So'ralgan ma'lumot yoki sahifa topilmadi.",
          405: "Server so'rovni qabul qilmadi. Iltimos, sahifani yangilang.",
          409: "Ma'lumot ziddiyati yuz berdi. Sahifani yangilab qayta tekshiring.",
          422: "Kiritilgan ma'lumotlar talabga javob bermaydi.",
          429: "Juda ko'p urinish qilindi. Iltimos, 1 daqiqa kutib qaytadan urinib ko'ring.",
          500: "Serverda ichki xatolik yuz berdi. Iltimos, birozdan so'ng qayta urinib ko'ring.",
          502: "Server vaqtincha javob bermayapti. Iltimos, birozdan so'ng qayta urinib ko'ring.",
          503: "Xizmat vaqtincha band. Iltimos, birozdan so'ng qayta urinib ko'ring.",
        };

        const codeMessages: Record<string, string> = {
          VERSION_CONFLICT:
            "Ma'lumot boshqa amal orqali yangilangan. Sahifani yangilab qayta urining.",
          IDEMPOTENCY_KEY_CONFLICT:
            "Bir xil amal kaliti bilan boshqa ma'lumot yuborildi. Amalni qaytadan boshlang.",
          SERIALIZATION_RETRY_EXHAUSTED:
            "Serverda bir vaqtning o'zida bandlik yuz berdi. Birozdan so'ng qayta urinib ko'ring.",
          LEGACY_CHARGE_EXISTS:
            "Ushbu qabul uchun avvalgi yechilmagan xizmat haqi yozuvi mavjud. Markaz egasi bilan tekshiring.",
          BILLING_STATE_MISSING:
            "Qabulning hisob-kitob holati topilmadi. Sahifani yangilab qayta tekshiring.",
          BILLING_STATE_INCONSISTENT:
            "Qabulning hisob-kitob holatida nomuvofiqlik aniqlandi. Sahifani yangilab tekshiring.",
          ASSIGNMENT_CAPACITY_EXCEEDED:
            "Biriktirilgan xizmatdagi barcha seanslar band qilingan.",
          ASSIGNMENT_COMPLETED_EXCEEDED:
            "Biriktirilgan xizmatdagi barcha seanslar allaqachon bajarilgan.",
          ATTENDANCE_ALREADY_COMMITTED:
            "Davomat allaqachon tasdiqlangan; statusni faqat davomat buyrug'i orqali o'zgartirish mumkin.",
          ABSENT_ALREADY_RESCHEDULED:
            "Bu qabul boshqa kunga ko'chirilgan; eski yozuvni keldi deb belgilab bo'lmaydi.",
          OWNER_SPECIALIST_LINK_REQUIRED:
            "Markaz egasi hisobiga mutaxassis profili biriktirilmagan. Klinik yozuvlar uchun profilni bog'lang.",
        };

        const rawMsg = Array.isArray(errData?.message)
          ? errData.message.join(', ')
          : typeof errData?.message === 'string'
            ? errData.message
            : '';

        const lower = rawMsg.toLowerCase();
        let errorMessage = '';

        if (backendCode && codeMessages[backendCode]) {
          errorMessage = codeMessages[backendCode];
        } else if (backendCode && rawMsg && rawMsg.trim().length > 0 && response.status !== 401) {
          errorMessage = rawMsg;
        } else if (lower.includes('phone number is already registered') || (lower.includes('phone') && lower.includes('already'))) {
          errorMessage = "Ushbu telefon raqami allaqachon ro'yxatdan o'tgan.";
        } else if (lower.includes('email') && (lower.includes('already') || lower.includes('exists'))) {
          errorMessage = "Ushbu email manzil allaqachon ro'yxatdan o'tgan.";
        } else if (lower.includes('already exists') || (response.status === 409 && !rawMsg)) {
          errorMessage = "Bu ma'lumot tizimda allaqachon mavjud.";
        } else if (lower.includes('invalid phone or password') || lower.includes('invalid credentials')) {
          errorMessage = "Telefon raqami yoki parol noto'g'ri.";
        } else if (lower.includes('inactive account') || lower.includes('account is inactive')) {
          errorMessage = "Ushbu hisob faol emas yoki bloklangan. Administratorga murojaat qiling.";
        } else if (lower.includes('user not found')) {
          errorMessage = "Foydalanuvchi topilmadi.";
        } else if (lower.includes('phone must be') || lower.includes('valid phone')) {
          errorMessage = "Telefon raqami noto'g'ri formatda kiritildi.";
        } else if (lower.includes('password must be')) {
          errorMessage = "Parol kamida 6 ta belgidan iborat bo'lishi kerak.";
        } else if (lower.includes('rate limit') || lower.includes('throttl') || lower.includes('too many requests')) {
          errorMessage = "Juda ko'p urinish qilindi. Iltimos, 1 daqiqa kuting.";
        } else if (response.status === 401) {
          errorMessage = friendlyErrors[401];
        } else if (['forbidden', 'forbidden resource', 'bad request', 'not found', 'internal server error', 'bad gateway', 'service unavailable'].includes(lower.trim()) && friendlyErrors[response.status]) {
          errorMessage = friendlyErrors[response.status];
        } else if (rawMsg && rawMsg.trim().length > 0) {
          errorMessage = rawMsg;
        } else if (friendlyErrors[response.status]) {
          errorMessage = friendlyErrors[response.status];
        } else {
          errorMessage = `Xatolik yuz berdi (${response.status}). Iltimos, qayta urinib ko'ring.`;
        }

        throw new ApiError(errorMessage, response.status, errData, {
          code: backendCode,
          requestId,
          retryable: isSerializationRetry || Boolean(errData?.retryable),
        });
      }

      if (response.status === 204) {
        return null as unknown as T;
      }

      const json = await response.json();
      if (this.sessionVersion !== sessionVersion) {
        throw new ApiError("Sessiya o'zgardi. Natijani qayta yuklab tekshiring.", 401, undefined, { code: 'SESSION_CHANGED' });
      }
      return json as T;
    } catch (err: any) {
      if (err instanceof ApiError) {
        throw err;
      }
      if (isSafeGet && !options.signal?.aborted && coldRetryCount < 2) {
        await new Promise((resolve) =>
          setTimeout(resolve, isTestRuntime ? 10 : 1200 * (coldRetryCount + 1)),
        );
        if (this.sessionVersion !== sessionVersion) {
          throw new ApiError("Sessiya o'zgardi. Natijani qayta yuklab tekshiring.", 401, undefined, { code: 'SESSION_CHANGED' });
        }
        return this.request<T>(
          endpoint,
          {
            ...options,
            _coldStartRetryCount: coldRetryCount + 1,
          },
          params,
        );
      }
      if (err?.name === 'AbortError') {
        throw new ApiError(
          options.signal?.aborted
            ? "So'rov bekor qilindi."
            : "Server javobi kechikmoqda. Iltimos, biroz kutib qayta urining.",
          options.signal?.aborted ? 0 : 504,
          undefined,
          { code: options.signal?.aborted ? 'REQUEST_ABORTED' : 'REQUEST_TIMEOUT', retryable: isSafeGet && !options.signal?.aborted },
        );
      }
      throw new ApiError(
        "Internet aloqasi yo'q yoki server javob bermayapti. Iltimos, internetni tekshiring.",
        0,
        undefined,
        { retryable: isSafeGet },
      );
    }
  }

  public get<T>(endpoint: string, params?: Record<string, any>, options?: RequestInit): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'GET' }, params);
  }

  public post<T>(endpoint: string, body?: any, options?: RequestInit): Promise<T> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'POST',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  public patch<T>(endpoint: string, body?: any, options?: RequestInit): Promise<T> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'PATCH',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }
}
