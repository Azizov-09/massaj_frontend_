import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/services/api";
import type { RevenueAnalyticsResponse, DebtAnalyticsResponse } from "@/services/api/analytics";
import { useStore } from "@/store";
import { owner } from "@/test/clinicFixtures";
import { AnalyticsPage, getAnalyticsChartDays } from "./AnalyticsPage";

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  AreaChart: () => <div />,
  Area: () => null,
  CartesianGrid: () => null,
  Tooltip: () => null,
  XAxis: () => null,
  YAxis: () => null,
}));

const revenue = {
  period: "thisMonth", timeZone: "Asia/Tashkent", from: "2026-12-01", to: "2026-12-12",
  cashReceipts: 123456, refunds: 0, netCashFlow: 123456, grossPerformedServiceFees: 100,
  chargeReversals: 0, netPerformedServiceFees: 100, depositCreditBalance: 0, expensesExcluded: 0,
} satisfies RevenueAnalyticsResponse;
const debt = {
  period: "thisMonth", timeZone: "Asia/Tashkent", from: "2026-12-01", to: "2026-12-12",
  familyDebt: 50, debtorCount: 1, familyDepositCredit: 0, performedServiceFeesInPeriod: 100,
  grossSessionChargesInPeriod: 100, chargeReversalsInPeriod: 0, refundsInPeriod: 0, topDebtors: [],
} satisfies DebtAnalyticsResponse;

beforeEach(() => {
  api.setToken("unit-test-access-token");
  useStore.setState({ currentUser: owner, transactions: [], parents: [], parentAccounts: {}, accountsError: null });
});

afterEach(() => {
  vi.restoreAllMocks();
  api.setToken(null);
});

describe("Server-authoritative analytics periods", () => {
  it("clears the old period on change, reports failures and retries without fabricated totals", async () => {
    let rejectYear!: (error: Error) => void;
    const revenueRequest = vi.spyOn(api.analytics, "getRevenue")
      .mockResolvedValueOnce(revenue)
      .mockImplementationOnce(() => new Promise((_, reject) => { rejectYear = reject; }))
      .mockResolvedValueOnce({ ...revenue, period: "thisYear", cashReceipts: 765432 });
    vi.spyOn(api.analytics, "getDebt").mockResolvedValue(debt);
    render(<AnalyticsPage />);
    await screen.findByText(/123[\s\u00a0]456/);

    fireEvent.click(screen.getByRole("button", { name: "Shu yil" }));
    expect(screen.queryByText(/123[\s\u00a0]456/)).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("yuklanmoqda");
    rejectYear(new Error("Hisobot yuklanmadi"));
    await screen.findByRole("alert");
    expect(screen.getAllByText("Tasdiqlanmagan")).toHaveLength(3);
    expect(screen.queryByText(/123[\s\u00a0]456/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Qayta urinish" }));
    await screen.findByText(/765[\s\u00a0]432/);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(revenueRequest).toHaveBeenLastCalledWith({ period: "thisYear" });
  });

  it("ignores a slow previous-period response", async () => {
    let resolveOld!: (value: RevenueAnalyticsResponse) => void;
    vi.spyOn(api.analytics, "getRevenue")
      .mockImplementationOnce(() => new Promise((resolve) => { resolveOld = resolve; }))
      .mockResolvedValueOnce({ ...revenue, period: "today", cashReceipts: 654321 });
    vi.spyOn(api.analytics, "getDebt").mockResolvedValue(debt);
    render(<AnalyticsPage />);
    fireEvent.click(screen.getByRole("button", { name: "Bugun" }));
    await screen.findByText(/654[\s\u00a0]321/);
    resolveOld(revenue);
    await waitFor(() => expect(screen.queryByText(/123[\s\u00a0]456/)).not.toBeInTheDocument());
    expect(screen.getByText(/654[\s\u00a0]321/)).toBeInTheDocument();
  });

  it("matches calendar-month and calendar-year labels including leap years", () => {
    expect(getAnalyticsChartDays("thisMonth", "2026-12-12")).toBe(12);
    expect(getAnalyticsChartDays("thisYear", "2026-12-12")).toBe(346);
    expect(getAnalyticsChartDays("thisYear", "2024-12-31")).toBe(366);
    expect(getAnalyticsChartDays("thisYear", "2026-01-01")).toBe(1);
    expect(getAnalyticsChartDays("thisMonth", "2026-01-01")).toBe(1);
    expect(getAnalyticsChartDays("last7Days", "2026-01-01")).toBe(7);
    expect(getAnalyticsChartDays("today", "2026-01-01")).toBe(1);
  });
});
