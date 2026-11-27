import { getAllPages } from "./pagination";
import { type ApiClient } from "./client";
import type { CreateParentDto, UpdateParentDto } from "./types";
import type { Parent } from "@/types";

export function normalizeParent(raw: any): Parent {
  if (!raw) return raw;
  const parentId = String(raw.parentId || raw.parent?.id || raw.id);
  const authUserIdRaw =
    raw.authUserId || raw.user?.authUserId || raw.user?.id || raw.userId;
  const fullName =
    raw.fullName || raw.user?.fullName || "Noma\u02bclum Ota-ona";
  const phone = raw.phone || raw.user?.phone || "";
  const address = raw.address || raw.parent?.address || "";
  const childrenIds = Array.isArray(raw.children)
    ? (
        raw.children as Array<
          string | { childId?: unknown; child?: { id?: unknown }; id?: unknown }
        >
      ).map((c) =>
        typeof c === "string"
          ? c
          : String(c.childId || c.child?.id || c.id || ""),
      )
    : Array.isArray(raw.childrenIds)
      ? raw.childrenIds.map(String)
      : [];

  return {
    id: parentId,
    parentId,
    authUserId: authUserIdRaw ? String(authUserIdRaw) : undefined,
    fullName,
    phone,
    address,
    role: "PARENT",
    status:
      raw.status === "ARCHIVED" || raw.user?.status === "ARCHIVED"
        ? "ARCHIVED"
        : raw.status === "INACTIVE" || raw.user?.status === "INACTIVE"
          ? "INACTIVE"
          : "ACTIVE",
    childrenIds,
    childrenCount:
      typeof raw._count?.children === "number" ? raw._count.children : undefined,
    createdAt: raw.createdAt || raw.user?.createdAt || new Date().toISOString(),
    avatar: raw.avatar,
    notes: raw.notes ?? raw.parent?.notes ?? undefined,
  };
}

export class ParentsApi {
  constructor(private client: ApiClient) {}

  public async getAll(params?: {
    page?: number;
    limit?: number;
  }): Promise<Parent[]> {
    if (!params?.page)
      return getAllPages(this.client, "/parents", params, normalizeParent);
    const res = await this.client.get<any>("/parents", params);
    const list = Array.isArray(res) ? res : res?.data || res?.items || [];
    return list.map(normalizeParent);
  }

  public async create(dto: CreateParentDto): Promise<Parent> {
    const res = await this.client.post<any>("/parents", dto);
    const item = res?.data || res;
    return normalizeParent(item);
  }

  /** Update parent profile (fullName, phone, address — NOT status) */
  public async update(id: string, dto: UpdateParentDto): Promise<Parent> {
    const res = await this.client.patch<any>(`/parents/${id}`, dto);
    const item = res?.data || res;
    return normalizeParent(item);
  }

  /** Update parent status via contract: PATCH /parents/:id/status { status } */
  public async updateStatus(
    id: string,
    status: "ACTIVE" | "INACTIVE",
  ): Promise<void> {
    await this.client.patch(`/parents/${id}/status`, { status });
  }

  /** Activate a parent account */
  public async activate(id: string): Promise<void> {
    await this.updateStatus(id, "ACTIVE");
  }

  /** Deactivate a parent account */
  public async deactivate(id: string): Promise<void> {
    await this.updateStatus(id, "INACTIVE");
  }

  /** Archive (soft-delete) a parent — preserves children, payments, history */
  public async archive(id: string): Promise<void> {
    await this.client.post(`/parents/${id}/archive`);
  }

  /** Restore a previously archived parent */
  public async restore(id: string): Promise<void> {
    await this.client.post(`/parents/${id}/restore`);
  }

  public async getMe(): Promise<Parent> {
    const res = await this.client.get<any>("/parent/me");
    const item = res?.data || res;
    return normalizeParent(item);
  }
}
