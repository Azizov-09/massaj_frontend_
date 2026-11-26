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
  constructor(private client: ApiClient) {}

  public async login(dto: LoginDto): Promise<LoginResponse> {
    const res = await this.client.post<LoginApiEnvelope>("/auth/login", dto);
    const token = res?.accessToken || res?.data?.accessToken || res?.token;
    const refreshToken = res?.refreshToken || res?.data?.refreshToken;
    const rawUser = res?.user || res?.data?.user;
    if (
      !token ||
      !(rawUser?.authUserId || rawUser?.id) ||
      !rawUser?.role ||
      !["SUPER_ADMIN", "ADMIN", "PARENT", "SPECIALIST"].includes(rawUser.role)
    )
      throw new ApiError("Server foydalanuvchini tasdiqlamadi", 502);
    if (token) {
      this.client.setToken(token);
    }
    if (refreshToken) {
      this.client.setInMemoryRefreshToken(refreshToken);
    }
    return {
      accessToken: token,
      refreshToken,
      user: normalizePublicUser(rawUser),
    };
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

  public async logout(refreshToken?: string): Promise<void> {
    try {
      const token = refreshToken || this.client.getInMemoryRefreshToken();
      await this.client.post(
        "/auth/logout",
        token ? { refreshToken: token } : {},
      );
    } catch {
      // Ignored
    } finally {
      this.client.setToken(null);
      this.client.setInMemoryRefreshToken(null);
    }
  }

  public async changePassword(dto: ChangePasswordDto): Promise<void> {
    await this.client.post("/auth/change-password", dto);
  }
}
