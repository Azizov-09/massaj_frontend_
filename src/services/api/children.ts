import {
  normalizeAttendance,
  normalizeAssessment,
  normalizeProgress,
} from "./clinical";
import { getAllPages, getPaginatedPage } from "./pagination";
import { isValidCalendarDate } from "@/utils/form-validation";
import type { ApiClient } from "./client";
import type { CreateChildDto, UpdateChildDto, LinkParentDto } from "./types";
import type {
  Assessment,
  AttendanceRecord,
  Child,
  PaginatedResult,
  ProgressNote,
} from "@/types";

export function normalizeChild(raw: any): Child {
  if (!raw) return raw;
  const firstName = raw.firstName || "";
  const lastName = raw.lastName || "";
  const fullName =
    raw.fullName ||
    (firstName || lastName
      ? `${firstName} ${lastName}`.trim()
      : "Noma’lum bola");

  const resolvedChildId = String(raw.childId || raw.id);
  const birthDate = raw.birthDate || raw.dateOfBirth || "";
  const birthDateKey = typeof birthDate === "string" ? birthDate.slice(0, 10) : "";
  const links = Array.isArray(raw.parents)
    ? (raw.parents as Array<{
        id?: string;
        parentId?: string;
        isPrimary?: boolean;
        parent?: {
          id?: string;
          phone?: string;
          user?: { fullName?: string; phone?: string };
        };
      }>)
    : [];
  const primaryLink = links.find((p) => Boolean(p?.isPrimary)) ?? links[0];
  const resolvedParentId =
    raw.parentId ??
    raw.primaryParentId ??
    primaryLink?.parentId ??
    primaryLink?.parent?.id ??
    "";
  const resolvedPrimaryParentId =
    raw.primaryParentId ??
    (primaryLink?.isPrimary
      ? (primaryLink?.parentId ?? primaryLink?.parent?.id)
      : undefined);
  const resolvedChildParentId =
    raw.childParentId ??
    (primaryLink && (primaryLink.parentId || primaryLink.parent?.id)
      ? primaryLink.id
      : undefined);

  return {
    id: resolvedChildId,
    childId: resolvedChildId,
    fullName,
    firstName: firstName || undefined,
    lastName: lastName || undefined,
    dateOfBirth: isValidCalendarDate(birthDateKey) ? birthDateKey : "",
    gender: raw.gender === "FEMALE" ? "FEMALE" : "MALE",
    parentId: resolvedParentId ? String(resolvedParentId) : "",
    primaryParentId: resolvedPrimaryParentId
      ? String(resolvedPrimaryParentId)
      : null,
    childParentId: resolvedChildParentId
      ? String(resolvedChildParentId)
      : undefined,
    phone: raw.phone || raw.parent?.phone || primaryLink?.parent?.user?.phone,
    address: raw.address,
    emergencyContact: raw.emergencyContact,
    status:
      raw.status === "ARCHIVED"
        ? "ARCHIVED"
        : raw.status === "INACTIVE"
          ? "INACTIVE"
          : "ACTIVE",
    notes: raw.notes,
    createdAt: raw.createdAt || new Date().toISOString(),
    avatar: raw.avatar,
    diagnosis: raw.diagnosis,
    allergies: raw.allergies,
  };
}

export class ChildrenApi {
  constructor(private client: ApiClient) {}

  public async getAll(params?: {
    search?: string;
    status?: string;
    page?: number;
    limit?: number;
  }): Promise<Child[]> {
    if (!params?.page)
      return getAllPages(this.client, "/children", params, normalizeChild);
    const res = await this.client.get<any>("/children", params);
    const list = Array.isArray(res) ? res : res?.data || res?.items || [];
    return list.map(normalizeChild);
  }

  public async create(dto: CreateChildDto): Promise<Child> {
    const res = await this.client.post<any>("/children", dto);
    const item = res?.data || res;
    return normalizeChild(item);
  }

  public async update(id: string, dto: UpdateChildDto): Promise<Child> {
    const res = await this.client.patch<any>(`/children/${id}`, dto);
    const item = res?.data || res;
    return normalizeChild(item);
  }

  public async archive(id: string): Promise<void> {
    await this.client.post(`/children/${id}/archive`);
  }

  public async restore(id: string): Promise<void> {
    await this.client.post(`/children/${id}/restore`);
  }

  public async linkParent(
    childId: string,
    parentId: string,
    dto: LinkParentDto,
  ): Promise<any> {
    return this.client.post(`/children/${childId}/parents/${parentId}`, dto);
  }

  public async getAssessmentsPage(
    childId: string,
    params?: { from?: string; to?: string; page?: number; limit?: number },
  ): Promise<PaginatedResult<Assessment>> {
    const res = await getPaginatedPage(
      this.client,
      `/children/${childId}/assessments`,
      params,
      normalizeAssessment,
    );
    return { items: res.items, meta: res.meta };
  }

  public async getAssessments(
    childId: string,
    params?: { from?: string; to?: string; limit?: number },
  ): Promise<Assessment[]> {
    return getAllPages(
      this.client,
      `/children/${childId}/assessments`,
      params,
      normalizeAssessment,
    );
  }

  public async getProgressPage(
    childId: string,
    params?: { from?: string; to?: string; page?: number; limit?: number },
  ): Promise<PaginatedResult<ProgressNote>> {
    const res = await getPaginatedPage(
      this.client,
      `/children/${childId}/progress`,
      params,
      normalizeProgress,
    );
    return { items: res.items, meta: res.meta };
  }

  public async getProgress(
    childId: string,
    params?: { from?: string; to?: string; limit?: number },
  ): Promise<ProgressNote[]> {
    return getAllPages(
      this.client,
      `/children/${childId}/progress`,
      params,
      normalizeProgress,
    );
  }

  public async getAttendancePage(
    childId: string,
    params?: { from?: string; to?: string; page?: number; limit?: number },
  ): Promise<PaginatedResult<AttendanceRecord>> {
    const res = await getPaginatedPage(
      this.client,
      `/children/${childId}/attendance`,
      params,
      normalizeAttendance,
    );
    return { items: res.items, meta: res.meta };
  }

  public async getAttendance(
    childId: string,
    params?: { from?: string; to?: string; limit?: number },
  ): Promise<AttendanceRecord[]> {
    return getAllPages(
      this.client,
      `/children/${childId}/attendance`,
      params,
      normalizeAttendance,
    );
  }
}
