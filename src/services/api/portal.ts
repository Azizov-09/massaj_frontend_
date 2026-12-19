import { normalizeAccount } from "./account";
import type { ApiClient } from "./client";
import { normalizeChild } from "./children";
import {
  normalizeAssessment,
  normalizeProgress,
  normalizeAttendance,
} from "./clinical";
import { normalizePayment, normalizeTransaction } from "./finance";
import { getAllPages, getPaginatedPage } from "./pagination";
import type {
  Assessment,
  AttendanceRecord,
  Child,
  PaginatedResult,
  Payment,
  ProgressNote,
  Transaction,
} from "@/types";

export class PortalApi {
  constructor(private client: ApiClient) {}

  // ─── Parent Portal (Strictly Paginated & Parent-Scoped) ───
  public async getMyChildrenPage(params?: {
    page?: number;
    limit?: number;
  }): Promise<PaginatedResult<Child>> {
    const res = await getPaginatedPage(
      this.client,
      "/parent/my-children",
      params,
      normalizeChild,
    );
    return { items: res.items, meta: res.meta };
  }

  public async getMyChildren(): Promise<Child[]> {
    return getAllPages(
      this.client,
      "/parent/my-children",
      { limit: 100 },
      normalizeChild,
    );
  }

  public async getMyAssessmentsPage(params?: {
    page?: number;
    limit?: number;
  }): Promise<PaginatedResult<Assessment>> {
    const res = await getPaginatedPage(
      this.client,
      "/parent/my-assessments",
      params,
      normalizeAssessment,
    );
    return { items: res.items, meta: res.meta };
  }

  public async getMyAssessments(): Promise<Assessment[]> {
    return getAllPages(
      this.client,
      "/parent/my-assessments",
      { limit: 100 },
      normalizeAssessment,
    );
  }

  public async getMyProgressPage(params?: {
    page?: number;
    limit?: number;
  }): Promise<PaginatedResult<ProgressNote>> {
    const res = await getPaginatedPage(
      this.client,
      "/parent/my-progress",
      params,
      normalizeProgress,
    );
    return { items: res.items, meta: res.meta };
  }

  public async getMyProgress(): Promise<ProgressNote[]> {
    return getAllPages(
      this.client,
      "/parent/my-progress",
      { limit: 100 },
      normalizeProgress,
    );
  }

  public async getMyPaymentsPage(params?: {
    page?: number;
    limit?: number;
  }): Promise<PaginatedResult<Payment>> {
    const res = await getPaginatedPage(
      this.client,
      "/parent/my-payments",
      params,
      normalizePayment,
    );
    return { items: res.items, meta: res.meta };
  }

  public async getMyPayments(): Promise<Payment[]> {
    return getAllPages(
      this.client,
      "/parent/my-payments",
      { limit: 100 },
      normalizePayment,
    );
  }

  public async getMyTransactionsPage(params?: {
    from?: string;
    to?: string;
    page?: number;
    limit?: number;
  }): Promise<PaginatedResult<Transaction>> {
    const res = await getPaginatedPage(
      this.client,
      "/parent/my-transactions",
      params,
      normalizeTransaction,
    );
    return { items: res.items, meta: res.meta };
  }

  public async getMyTransactions(): Promise<Transaction[]> {
    return getAllPages(
      this.client,
      "/parent/my-transactions",
      { limit: 100 },
      normalizeTransaction,
    );
  }

  public async getMyAttendancesPage(params?: {
    page?: number;
    limit?: number;
  }): Promise<PaginatedResult<AttendanceRecord>> {
    const res = await getPaginatedPage(
      this.client,
      "/parent/my-attendances",
      params,
      normalizeAttendance,
    );
    return { items: res.items, meta: res.meta };
  }

  public async getMyAttendances(): Promise<AttendanceRecord[]> {
    return getAllPages(
      this.client,
      "/parent/my-attendances",
      { limit: 100 },
      normalizeAttendance,
    );
  }

  public async getMyBalance(): Promise<{
    parentId?: string;
    balance: number;
    debt: number;
    net?: number;
  }> {
    const res = await this.client.get<any>("/parent/my-balance");
    const body = res?.data || res;
    const normalized = normalizeAccount(body);
    return {
      ...normalized,
      parentId: body?.parentId ? String(body.parentId) : undefined,
      net: Number.isFinite(body?.net) ? Number(body.net) : undefined,
    };
  }
}
