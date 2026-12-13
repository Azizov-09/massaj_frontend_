import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { api } from "@/services/api";
import { useStore } from "@/store";
import type { DashboardAnalytics } from "@/types";
import { owner } from "@/test/clinicFixtures";
import { SuperAdminDashboard } from "./SuperAdminDashboard";

const dashboard = {
  localToday: "2026-12-12", activeChildren: 1, todayAppointments: 0, todayReceipts: 123456,
  netPerformedServiceFees: 200, familyDebt: 100, todayPresent: 0, todayAbsent: 0,
  todayPending: 0, todayPerformedServiceFees: 0, debtorCount: 1,
} as DashboardAnalytics;

beforeEach(() => {
  api.setToken("unit-test-access-token");
  useStore.setState({ currentUser: owner, children: [], parents: [], appointments: [], payments: [], parentAccounts: {}, accountsError: null });
});
afterEach(() => { vi.restoreAllMocks(); api.setToken(null); });

describe("Dashboard financial source and request state", () => {
  it("shows a server error instead of a zero-valued financial fallback and allows retry", async () => {
    vi.spyOn(api.analytics, "getDashboard")
      .mockRejectedValueOnce(new Error("Hisobot vaqtincha mavjud emas"))
      .mockResolvedValueOnce(dashboard);
    render(<MemoryRouter><SuperAdminDashboard /></MemoryRouter>);
    expect(screen.getByText("Bosh sahifa ko‘rsatkichlari yuklanmoqda…")).toHaveAttribute("role", "status");
    expect(await screen.findByRole("alert")).toHaveTextContent("Hisobot vaqtincha mavjud emas");
    expect(screen.getAllByText("Tasdiqlanmagan")).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: "Qayta urinish" }));
    await screen.findByText(/123[\s\u00a0]456/);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("clears the previous owner's totals immediately when the session owner changes", async () => {
    vi.spyOn(api.analytics, "getDashboard")
      .mockResolvedValueOnce(dashboard)
      .mockImplementationOnce(() => new Promise(() => {}));
    render(<MemoryRouter><SuperAdminDashboard /></MemoryRouter>);
    await screen.findByText(/123[\s\u00a0]456/);
    act(() => useStore.setState({ currentUser: { ...owner, id: "other-owner", authUserId: "other-owner" } }));
    expect(screen.queryByText(/123[\s\u00a0]456/)).not.toBeInTheDocument();
    expect(screen.getByText("Bosh sahifa ko‘rsatkichlari yuklanmoqda…")).toHaveAttribute("role", "status");
  });
});
