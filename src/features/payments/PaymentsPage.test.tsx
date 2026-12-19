import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PaymentsPage } from "./PaymentsPage";
import { useStore } from "@/store";
import { api } from "@/services/api";
import { owner, parent, workflowContract } from "@/test/clinicFixtures";

const original = useStore.getState().recordPayment;
beforeEach(() => {
  localStorage.clear();
  api.workflow.configure(workflowContract);
  useStore.setState({ currentUser: owner, parents: [parent], payments: [], parentAccounts: {} });
});
afterEach(() => {
  useStore.setState({ recordPayment: original });
  api.workflow.configure(null);
  vi.restoreAllMocks();
});

it("allows clearing payment amounts and rejects invalid amounts without creating a payment", () => {
  const record = vi.fn();
  useStore.setState({ recordPayment: record });
  render(<MemoryRouter><PaymentsPage /></MemoryRouter>);
  fireEvent.change(screen.getByRole("combobox", { name: "Ota-ona" }), { target: { value: parent.id } });
  const input = screen.getByRole("spinbutton", { name: /Summa/ });
  for (const value of ["0", "", "-1", "1.5", "2000000001"]) {
    fireEvent.change(input, { target: { value } });
    fireEvent.submit(input.closest("form")!);
  }
  expect(record).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { value: "0" } });
  fireEvent.change(input, { target: { value: "" } });
  expect(input).toHaveValue(null);
  fireEvent.change(input, { target: { value: "10000" } });
  fireEvent.change(screen.getByLabelText(/Izoh/), { target: { value: "A".repeat(1001) } });
  fireEvent.submit(input.closest("form")!);
  expect(screen.getByRole("alert")).toHaveTextContent("1000 ta belgidan oshmasligi kerak");
  expect(record).not.toHaveBeenCalled();
});

it("filters receipts by the center calendar day across UTC midnight", async () => {
  useStore.setState({ payments: [{
    id: "receipt-night", transactionId: "tx-night", parentId: parent.id, amount: 100000, method: "CASH",
    createdAt: "2026-12-17T21:00:00.000Z",
    date: "2026-12-17T21:00:00.000Z", createdBy: owner.id, notes: "Toshkent tungi to‘lov",
  }] });
  render(<MemoryRouter><PaymentsPage /></MemoryRouter>);
  fireEvent.change(screen.getByLabelText("Boshlanish sanasi"), { target: { value: "2026-12-18" } });
  fireEvent.change(screen.getByLabelText("Tugash sanasi"), { target: { value: "2026-12-18" } });
  await waitFor(() => expect(screen.getByText("Toshkent tungi to‘lov")).toBeInTheDocument());
  fireEvent.change(screen.getByLabelText("Qidirish"), { target: { value: "missing" } });
  expect(screen.queryByText("Toshkent tungi to‘lov")).not.toBeInTheDocument();
});
