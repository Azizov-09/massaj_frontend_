import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, it, expect, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { useStore } from "@/store";
import { owner, parent, child, sibling } from "@/test/clinicFixtures";
import { DebtorsPage } from "./DebtorsPage";
import { api } from "@/services/api";
import type { PaginatedResult, DebtorSummary } from "@/types";

const response: PaginatedResult<DebtorSummary> = {
  items: [{ parentId: parent.id, balance: 0, debt: 75000, net: -75000,
    parent: { id: parent.id, fullName: parent.fullName, phone: parent.phone },
    children: [child, sibling].map((item) => ({ id: item.id, fullName: item.fullName, firstName: item.fullName, lastName: "" })) }],
  meta: { page: 1, limit: 50, total: 1, totalPages: 1 },
};
beforeEach(() => {
  vi.spyOn(api.finance, "getDebtorsPage").mockResolvedValue(response);
  useStore.setState({
    currentUser: owner,
    parents: [parent],
    children: [child, sibling],
    parentAccounts: { parent: { parentId: "parent", balance: 0, debt: 75000 } },
    accountsError: null,
  });
});
afterEach(() => vi.restoreAllMocks());
it("shows one server debtor per family and links to the parent wallet", async () => {
  render(
    <MemoryRouter>
      <DebtorsPage />
    </MemoryRouter>,
  );
  expect(
    await screen.findAllByRole("heading", { name: parent.fullName }),
  ).toHaveLength(1);
  expect(screen.getByText(/Birinchi bola, Ikkinchi bola/)).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: /Balans to‘ldirish/ }),
  ).toHaveAttribute(
    "href",
    "/dashboard/super-admin/cash?tab=payments&parentId=parent",
  );
});
it("does not hide a debtor API failure behind cached account data or zero debt", async () => {
  vi.mocked(api.finance.getDebtorsPage).mockRejectedValue(new Error("Hisob yuklanmadi"));
  useStore.setState({ parentAccounts: {}, accountsError: "Hisob yuklanmadi" });
  render(
    <MemoryRouter>
      <DebtorsPage />
    </MemoryRouter>,
  );
  expect(await screen.findByRole("alert")).toHaveTextContent("Hisob yuklanmadi");
  expect(screen.queryByText("Qarzdorlik yo‘q.")).not.toBeInTheDocument();
});
it("shows loading without cached financial rows and recovers after retry", async () => {
  vi.mocked(api.finance.getDebtorsPage).mockRejectedValueOnce(new Error("Server vaqtincha band"));
  render(<MemoryRouter><DebtorsPage /></MemoryRouter>);
  expect(screen.getByRole("status")).toHaveTextContent("Qarzdorlar yuklanmoqda");
  expect(screen.queryByText("Qarzdorlik yo‘q.")).not.toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: parent.fullName })).not.toBeInTheDocument();
  await screen.findByRole("alert");
  fireEvent.click(screen.getByRole("button", { name: "Qayta urinish" }));
  expect(await screen.findByRole("heading", { name: parent.fullName })).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
it("does not retain previous-page debtors when the next page fails", async () => {
  vi.mocked(api.finance.getDebtorsPage)
    .mockResolvedValueOnce({ ...response, meta: { page: 1, limit: 50, total: 51, totalPages: 2 } })
    .mockRejectedValueOnce(new Error("Ikkinchi sahifa yuklanmadi"));
  render(<MemoryRouter><DebtorsPage /></MemoryRouter>);
  await screen.findByRole("heading", { name: parent.fullName });
  fireEvent.click(screen.getByRole("button", { name: "Keyingi sahifa" }));
  expect(screen.queryByRole("heading", { name: parent.fullName })).not.toBeInTheDocument();
  expect(await screen.findByRole("alert")).toHaveTextContent("Ikkinchi sahifa yuklanmadi");
  expect(screen.queryByText("Qarzdorlik yo‘q.")).not.toBeInTheDocument();
});
it("parent cannot see another family debt or enter a payment", () => {
  useStore.setState({
    currentUser: parent,
    parents: [parent, { ...parent, id: "foreign", fullName: "Boshqa oila" }],
    parentAccounts: {
      foreign: { parentId: "foreign", balance: 0, debt: 100000 },
      parent: { parentId: "parent", balance: 0, debt: 0 },
    },
  });
  render(
    <MemoryRouter>
      <DebtorsPage />
    </MemoryRouter>,
  );
  expect(screen.queryByText("Boshqa oila")).not.toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: /Balans to‘ldirish/ }),
  ).not.toBeInTheDocument();
});
