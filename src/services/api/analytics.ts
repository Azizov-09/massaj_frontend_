import type { DashboardAnalytics } from "@/types";
import type { ApiClient } from "./client";

export interface AnalyticsPeriodParams {
  period?:
    | "today"
    | "yesterday"
    | "last7Days"
    | "thisWeek"
    | "thisMonth"
    | "lastMonth"
    | "thisYear";
  from?: string;
  to?: string;
}

export interface RevenueAnalyticsResponse {
  period: string;
  timeZone: string;
  from: string;
  to: string;
  cashReceipts: number;
  refunds: number;
  netCashFlow: number;
  grossPerformedServiceFees: number;
  chargeReversals: number;
  netPerformedServiceFees: number;
  depositCreditBalance: number;
  expensesExcluded: number;
}

export interface DebtAnalyticsResponse {
  period: string;
  timeZone: string;
  from: string;
  to: string;
  familyDebt: number;
  debtorCount: number;
  familyDepositCredit: number;
  performedServiceFeesInPeriod: number;
  grossSessionChargesInPeriod: number;
  chargeReversalsInPeriod: number;
  refundsInPeriod: number;
  topDebtors: Array<{
    parentId: string;
    debt: number;
    fullName: string;
    phone: string;
  }>;
}

export interface FinancialReportSummary {
  totalIn: number;
  totalOut: number;
  net: number;
  cashReceiptsByPaidAt: number;
  paymentsTotal: number;
  refundsTotal: number;
  grossSessionChargesTotal: number;
  chargeReversalsTotal: number;
  netPerformedServiceFees: number;
  adjustmentsNet: number;
  expensesTotal: number;
}

export interface FinancialReportResponse {
  items: Array<Record<string, unknown>>;
  meta: { page: number; limit: number; total: number; totalPages: number };
  summary: FinancialReportSummary;
}

function unwrapPayload<T>(res: unknown): T {
  if (res && typeof res === "object" && "data" in res) {
    const inner = (res as { data?: unknown }).data;
    if (inner !== undefined) return inner as T;
  }
  return res as T;
}

export class AnalyticsApi {
  constructor(private client: ApiClient) {}

  public async getDashboard(): Promise<DashboardAnalytics> {
    const res = await this.client.get<unknown>("/analytics/dashboard");
    return unwrapPayload<DashboardAnalytics>(res);
  }

  public async getRevenue(
    params?: AnalyticsPeriodParams,
  ): Promise<RevenueAnalyticsResponse> {
    const res = await this.client.get<unknown>("/analytics/revenue", params);
    return unwrapPayload<RevenueAnalyticsResponse>(res);
  }

  public async getDebt(
    params?: AnalyticsPeriodParams,
  ): Promise<DebtAnalyticsResponse> {
    const res = await this.client.get<unknown>("/analytics/debt", params);
    return unwrapPayload<DebtAnalyticsResponse>(res);
  }

  public async getFinancialReport(params?: {
    from?: string;
    to?: string;
    parentId?: string;
    childId?: string;
    type?: string;
    page?: number;
    limit?: number;
  }): Promise<FinancialReportResponse> {
    const res = await this.client.get<unknown>("/reports/financial", params);
    return unwrapPayload<FinancialReportResponse>(res);
  }
}
