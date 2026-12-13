import { ApiError } from "./client";
import type { ApiClient } from "./client";
import type { LoginDto, LoginResponse, ChangePasswordDto, UpdateMeDto } from "./types";

type RawUserPayload = Partial<LoginResponse["user"]> & {
  specialist?: { id?: string | null } | null;
  parent?: { id?: string | null } | null;
};

interface LoginApiEnvelope {
  accessToken?: string;
  refreshToken?: string;
  token?: string;
  user?: RawUserPayload;
  data?: {
    accessToken?: string;
    refreshToken?: string;
    user?: RawUserPayload;
  };
}

function unwrapUserEnvelope(res: unknown): RawUserPayload {
  if (res && typeof res === "object" && "data" in res) {
    const inner = (res as { data?: unknown }).data;
    if (inner && typeof inner === "object") return inner as RawUserPayload;
  }
  return (res && typeof res === "object" ? res : {}) as RawUserPayload;
}

export function normalizePublicUser(
  raw: RawUserPayload | null | undefined,
): LoginResponse["user"] {
  const authUserId = raw?.authUserId || raw?.id;
  const role: LoginResponse["user"]["role"] =
    raw?.role === "SUPER_ADMIN" ||
    raw?.role === "ADMIN" ||
    raw?.role === "SPECIALIST" ||
    raw?.role === "PARENT"
      ? raw.role
      : (() => {
          throw new ApiError("Server foydalanuvchi rolini tasdiqlamadi", 502);
        })();

  return {
    id: String(authUserId),
    authUserId: String(authUserId),
    phone: String(raw?.phone || ""),
    fullName: raw?.fullName || undefined,
    role,
    status: raw?.status,
    specialistId: raw?.specialistId ?? raw?.specialist?.id ?? null,
    parentId:
      raw?.parentId ??
      (role === "PARENT" ? raw?.parent?.id ?? null : null),
    specialistLinkCode: raw?.specialistLinkCode ?? null,
  };
}

export class AuthApi {
  private logoutPromise: Promise<void> | null = null;
  private loginPending = false;
  private loginRequestPromise: Promise<LoginApiEnvelope> | null = null;

  constructor(private client: ApiClient) {}

  public async login(dto: LoginDto): Promise<LoginResponse> {
    if (this.loginPending) {
      throw new ApiError("Tizimga kirish so'rovi davom etmoqda. Iltimos, kuting.", 409, undefined, { code: "LOGIN_IN_PROGRESS" });
    }
    this.loginPending = true;
    const sessionVersion = this.client.getSessionVersion();
    try {
      // Finish cookie rotation/revocation before a subsequent login sets a cookie.
      if (this.logoutPromise) await this.logoutPromise.catch(() => undefined);
      await this.client.waitForPendingRefresh().catch(() => undefined);
      if (this.client.getSessionVersion() !== sessionVersion) {
        throw new ApiError("Sessiya o'zgardi. Qayta tizimga kiring.", 401, undefined, { code: "SESSION_CHANGED" });
      }
      const loginRequest = this.client.post<LoginApiEnvelope>("/auth/login", dto);
      this.loginRequestPromise = loginRequest;
      const res = await loginRequest;
      const token = res?.accessToken || res?.data?.accessToken || res?.token;
      const rawUser = res?.user || res?.data?.user;
      if (
        !token ||
        !(rawUser?.authUserId || rawUser?.id) ||
        !rawUser?.role ||
        !["SUPER_ADMIN", "ADMIN", "PARENT", "SPECIALIST"].includes(rawUser.role)
      )
        throw new ApiError("Server foydalanuvchini tasdiqlamadi", 502);
      this.client.setToken(token);
      this.client.setRefreshToken(null);
      return {
        accessToken: token,
        user: normalizePublicUser(rawUser),
      };
    } finally {
      this.loginRequestPromise = null;
      this.loginPending = false;
    }
  }

  public async getMe(): Promise<LoginResponse["user"]> {
    const res = await this.client.get<unknown>("/auth/me");
    const rawUser = unwrapUserEnvelope(res);
    if (!(rawUser?.authUserId || rawUser?.id)) {
      throw new ApiError("Foydalanuvchi profili serverda tasdiqlanmadi", 502);
    }
    return normalizePublicUser(rawUser);
  }

  public async updateMe(dto: UpdateMeDto): Promise<LoginResponse["user"]> {
    const res = await this.client.patch<unknown>("/auth/me", dto);
    const rawUser = unwrapUserEnvelope(res);
    if (!(rawUser?.authUserId || rawUser?.id)) {
      throw new ApiError("Profil yangilanishi serverda tasdiqlanmadi", 502);
    }
    return normalizePublicUser(rawUser);
  }

  public async logout(): Promise<void> {
    if (this.logoutPromise) return this.logoutPromise;
    this.client.invalidateSession();
    const logoutPromise = (async () => {
      // Even a discarded refresh response can rotate its HttpOnly cookie. Let
      // it settle before revoking the resulting server session and cookie.
      await this.client.waitForPendingRefresh().catch(() => undefined);
      // An in-flight login can also write Set-Cookie after its response is
      // rejected locally. Revoke that cookie only after the login has settled.
      await this.loginRequestPromise?.catch(() => undefined);
      await this.client.post("/auth/logout", {});
    })();
    this.logoutPromise = logoutPromise;
    try {
      await logoutPromise;
    } finally {
      if (this.logoutPromise === logoutPromise) this.logoutPromise = null;
    }
  }

  public async changePassword(dto: ChangePasswordDto): Promise<void> {
    await this.client.post("/auth/change-password", dto);
  }
}
