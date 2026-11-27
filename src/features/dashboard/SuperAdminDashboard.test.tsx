import { render, screen } from "@testing-library/react";
import { beforeEach, it, expect } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { useStore } from "@/store";
import { owner, parent, child } from "@/test/clinicFixtures";
import { SuperAdminDashboard } from "./SuperAdminDashboard";
beforeEach(() =>
  useStore.setState({
    currentUser: owner,
    parents: [parent],
    children: [child],
    appointments: [],
    payments: [],
    parentAccounts: {},
    accountsError: null,
  }),
);
it("shows the simplified owner workspace and direct quick action links", () => {
  render(
    <MemoryRouter>
      <SuperAdminDashboard />
    </MemoryRouter>,
  );
  expect(
    screen.getByRole("heading", { level: 1, name: "Bosh sahifa" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "+ Mijoz qo‘shish" }),
  ).toHaveAttribute("href", "/dashboard/super-admin/clients?new=1");
  expect(
    screen.getByRole("link", { name: "+ Qabul yaratish" }),
  ).toHaveAttribute("href", "/dashboard/super-admin/attendance?new=1");
  expect(
    screen.getByRole("link", { name: "+ To‘lov qayd qilish" }),
  ).toHaveAttribute("href", "/dashboard/super-admin/cash?tab=payments");
  expect(screen.queryByText(/mutaxassis faol/)).not.toBeInTheDocument();
});
it("does not fabricate a debt total when family accounts are unavailable", () => {
  render(
    <MemoryRouter>
      <SuperAdminDashboard />
    </MemoryRouter>,
  );
  expect(screen.getByText("Tasdiqlanmagan")).toBeInTheDocument();
});
