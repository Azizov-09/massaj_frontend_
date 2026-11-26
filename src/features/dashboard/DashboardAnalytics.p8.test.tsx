import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { SuperAdminDashboard } from "./SuperAdminDashboard";
import { api } from "@/services/api";
import { useStore } from "@/store";
import { owner } from "@/test/clinicFixtures";

describe("SuperAdminDashboard canonical analytics contract (B.7)", () => {
  beforeEach(() => {
    api.setToken("jwt-owner-token");
    useStore.setState({
      currentUser: owner,
      children: [],
      parents: [],
      appointments: [],
      payments: [],
      parentAccounts: {},
      accountsError: null,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    api.setToken(null);
  });

  it("separates todayReceipts and netPerformedServiceFees and shows canonical familyDebt metrics", async () => {
    vi.spyOn(api.analytics, "getDashboard").mockResolvedValue({
      timeZone: "Asia/Tashkent",
      localToday: "2026-11-26",
      activeChildren: 12,
      activeSpecialists: 2,
      todayAppointments: 5,
      todayPresent: 3,
      todayAbsent: 1,
      todayPending: 1,
      todayAttendanceSummary: { total: 5, present: 3, absent: 1, pending: 1 },
      todayReceipts: 500000,
      monthlyReceipts: 1500000,
      totalReceipts: 4200000,
      todayPerformedServiceFees: 320000,
      monthlyPerformedServiceFees: 1200000,
      netPerformedServiceFees: 3800000,
      grossPerformedServiceFees: 4000000,
      totalChargeReversals: 200000,
      totalRefunds: 100000,
      familyDebt: 450000,
      debtorCount: 2,
      familyDepositCredit: 733000,
      attendanceRate: "75.0",
      absenceRate: "25.0",
      noShowRate: "0.0",
    });

    render(
      <MemoryRouter>
        <SuperAdminDashboard />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/500[\s\u00a0]000/)).toBeInTheDocument();
    });
    expect(screen.getByText("Bugungi tushum")).toBeInTheDocument();
    expect(screen.getByText("Bajarilgan xizmat haqlari")).toBeInTheDocument();
    expect(screen.getByText(/3[\s\u00a0]800[\s\u00a0]000/)).toBeInTheDocument();
    expect(screen.getByText("Oila qarzdorligi")).toBeInTheDocument();
    expect(screen.getByText(/450[\s\u00a0]000/)).toBeInTheDocument();
    expect(screen.getByText(/Keldi: 3 · Kelmadi: 1 · Kutilmoqda: 1/)).toBeInTheDocument();
    expect(screen.queryByText(/totalRevenue|totalDebt|monthlyDebt/i)).not.toBeInTheDocument();
  });
});
