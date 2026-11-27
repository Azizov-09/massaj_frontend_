import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/services/api";
import { useStore } from "@/store";
import {
  clearUserPendingOperations,
  getPendingOperation,
} from "@/services/pending-operation";
import { AttendancePage } from "./AttendancePage";
import { PaymentsPage } from "@/features/payments/PaymentsPage";
import { ParentTransactionsPage } from "@/features/transactions/ParentTransactionsPage";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Modal } from "@/components/ui/Modal";
import { AssessmentsPage } from "@/features/assessments/AssessmentsPage";
import { LoginPage } from "@/features/auth/LoginPage";
import { ClientsWorkspacePage } from "@/features/parents/ClientsWorkspacePage";
import { CashPage } from "@/features/payments/CashPage";
import { appointment, child, owner, parent, service, workflowContract } from "@/test/clinicFixtures";
import { getCenterDateString } from "@/utils";

describe("FIN-005 idempotency, parent wallet/transactions, user isolation & A11y final verification", () => {
  const originalCommit = useStore.getState().commitReception;
  const originalRecordPayment = useStore.getState().recordPayment;

  beforeEach(() => {
    clearUserPendingOperations();
    sessionStorage.clear();
    api.workflow.configure(workflowContract);
    useStore.setState({
      currentUser: owner,
      isAuthenticated: true,
      children: [child],
      parents: [parent],
      services: [service],
      appointments: [{ ...appointment, date: getCenterDateString(), version: 0 }],
      attendance: [],
      serviceAssignments: [],
      parentAccounts: { [parent.id]: { parentId: parent.id, balance: 0, debt: 50000 } },
      transactions: [],
      payments: [],
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    clearUserPendingOperations();
    sessionStorage.clear();
    api.workflow.configure(null);
    useStore.setState({
      commitReception: originalCommit,
      recordPayment: originalRecordPayment,
    });
  });

  it("preserves original idempotencyKey and expectedVersion across lost response, background refetch, and reload, then isolates by userId on session expiry", async () => {
    const postSpy = vi
      .spyOn(api.workflow, "commitAttendance")
      .mockRejectedValueOnce(new Error("Aloqa uzildi"))
      .mockResolvedValueOnce({
        appointment: {
          ...appointment,
          date: getCenterDateString(),
          version: 1,
          attendanceStatus: "PRESENT",
          actualArrivalTime: "2026-11-27T10:00:00.000Z",
        },
        attendance: {
          id: "att-1",
          appointmentId: appointment.id,
          childId: child.id,
          specialistId: "spec-1",
          date: getCenterDateString(),
          status: "PRESENT",
          note: "Keldi izohi",
          createdAt: "2026-11-27T10:00:00.000Z",
        },
        assignment: {
          id: appointment.assignmentId!,
          childId: child.id,
          parentId: parent.id,
          serviceId: service.id,
          totalSessions: 10,
          completedSessions: 1,
          price: 100000,
          durationMinutes: 30,
          workingDays: [1, 2, 3, 4, 5, 6],
          startDate: getCenterDateString(),
          startTime: null,
          status: "ACTIVE",
          createdAt: "2026-11-27T09:00:00.000Z",
        },
        parentAccount: { parentId: parent.id, balance: 0, debt: 150000 },
      });
    vi.spyOn(api.finance, "getTransactions").mockResolvedValue([]);

    const view = render(
      <MemoryRouter>
        <AttendancePage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Keldi" }));
    fireEvent.change(screen.getByLabelText(/Izoh/), { target: { value: "Keldi izohi" } });
    fireEvent.click(screen.getByRole("button", { name: "Tasdiqlash" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Aloqa uzildi");

    const savedRecord = getPendingOperation(owner.id, "reception-commit", appointment.id);
    expect(savedRecord).toMatchObject({
      userId: owner.id,
      expectedVersion: 0,
      payload: { id: appointment.id, status: "PRESENT", note: "Keldi izohi" },
    });

    // Simulate reload / unmount + background refetch bumping version locally to 1
    view.unmount();
    useStore.setState({
      appointments: [{ ...appointment, date: getCenterDateString(), version: 1 }],
    });

    render(
      <MemoryRouter>
        <AttendancePage />
      </MemoryRouter>,
    );

    expect(screen.getByText(/Tugallanmagan davomat amallari/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Qayta yuborish" }));

    await waitFor(() => expect(postSpy).toHaveBeenCalledTimes(2));
    expect(postSpy.mock.calls[0][1]).toMatchObject({
      expectedVersion: 0,
      idempotencyKey: savedRecord!.idempotencyKey,
      note: "Keldi izohi",
    });
    expect(postSpy.mock.calls[1][1]).toMatchObject({
      expectedVersion: 0,
      idempotencyKey: savedRecord!.idempotencyKey,
      note: "Keldi izohi",
    });
    await waitFor(() =>
      expect(getPendingOperation(owner.id, "reception-commit", appointment.id)).toBeNull(),
    );

    // Confirm expireSession isolates pending operations across user switch
    vi.spyOn(api.auth, "logout").mockResolvedValue();
    postSpy.mockRejectedValueOnce(new Error("Network lost"));
    fireEvent.click(screen.getByRole("button", { name: "Keldi" }));
    fireEvent.click(screen.getByRole("button", { name: "Tasdiqlash" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Network lost");
    expect(getPendingOperation(owner.id, "reception-commit", appointment.id)).not.toBeNull();
    useStore.getState().expireSession();
    expect(getPendingOperation(owner.id, "reception-commit", appointment.id)).toBeNull();
  });

  it("retains pending top-up across remount and reuses the same key on retry", async () => {
    const topUpSpy = vi
      .spyOn(api.workflow, "topUp")
      .mockRejectedValueOnce(new Error("Server vaqtincha javob bermayapti"))
      .mockResolvedValueOnce({
        payment: {
          id: "pay-1",
          parentId: parent.id,
          amount: 100000,
          method: "CASH",
          paidAt: "2026-11-27T10:00:00.000Z",
        },
        parentAccount: { parentId: parent.id, balance: 50000, debt: 0 },
      });
    vi.spyOn(api.finance, "getTransactions").mockResolvedValue([]);

    const view = render(
      <MemoryRouter>
        <PaymentsPage />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByRole("combobox", { name: "Ota-ona" }), {
      target: { value: parent.id },
    });
    fireEvent.change(screen.getByLabelText(/Summa/), {
      target: { value: "100000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "To‘lovni saqlash" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Server vaqtincha javob bermayapti",
    );

    const pendingPay = getPendingOperation(owner.id, "payment-topup", "active");
    expect(pendingPay).toMatchObject({
      payload: { parentId: parent.id, amount: 100000, method: "CASH" },
    });

    view.unmount();
    render(
      <MemoryRouter>
        <PaymentsPage />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Tugallanmagan to‘lov urinishi mavjud/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Qayta yuborish" }));

    await waitFor(() => expect(topUpSpy).toHaveBeenCalledTimes(2));
    expect(topUpSpy.mock.calls[0][0]).toMatchObject({
      parentId: parent.id,
      amount: 100000,
      idempotencyKey: pendingPay!.idempotencyKey,
    });
    expect(topUpSpy.mock.calls[1][0]).toMatchObject({
      parentId: parent.id,
      amount: 100000,
      idempotencyKey: pendingPay!.idempotencyKey,
    });
    await waitFor(() =>
      expect(getPendingOperation(owner.id, "payment-topup", "active")).toBeNull(),
    );
  });

  it("loads parent transactions cleanly from /parent/my-transactions even when workflow ledger flag is disabled", async () => {
    api.workflow.configure(null);
    useStore.setState({ currentUser: parent });
    vi.spyOn(api.portal, "getMyTransactionsPage").mockResolvedValue({
      items: [
        {
          id: "tx-parent-1",
          parentId: parent.id,
          type: "PAYMENT",
          direction: "IN",
          amount: 150000,
          date: "2026-11-27T08:00:00.000Z",
          description: "Kassadan to‘ldirish",
          createdAt: "2026-11-27T08:00:00.000Z",
          createdBy: owner.id,
        },
      ],
      meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
    });

    render(<ParentTransactionsPage />);
    expect(await screen.findByText("Kassadan to‘ldirish")).toBeInTheDocument();
  });

  it("provides skip-to-content link, modal focus restoration, and keyboard-native KPI buttons", () => {
    const layoutView = render(
      <MemoryRouter>
        <Routes>
          <Route element={<DashboardLayout />}>
            <Route index element={<div>Main</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    const skipLink = screen.getByRole("link", { name: "Asosiy kontentga o‘tish" });
    expect(skipLink).toHaveAttribute("href", "#main-content");
    layoutView.unmount();

    const trigger = document.createElement("button");
    trigger.textContent = "Open Dialog";
    document.body.appendChild(trigger);
    trigger.focus();

    const onClose = vi.fn();
    const { rerender, unmount: unmountModal } = render(
      <Modal isOpen title="Test Modal" onClose={onClose}>
        <p>Body</p>
      </Modal>,
    );
    rerender(
      <Modal isOpen={false} title="Test Modal" onClose={onClose}>
        <p>Body</p>
      </Modal>,
    );
    expect(document.activeElement).toBe(trigger);
    unmountModal();
    trigger.remove();

    const assessmentsView = render(
      <MemoryRouter>
        <AssessmentsPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole("button", { name: /Jami baholashlar/i })).toBeInTheDocument();
    assessmentsView.unmount();

    const loginView = render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );
    expect(screen.queryByText(/\+998 71 200 00 00/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Parolni unutdingizmi/i }));
    expect(screen.queryByText(/SMS orqali/i)).not.toBeInTheDocument();
    expect(screen.getAllByText(/markaz egasi/i).length).toBeGreaterThan(0);
    loginView.unmount();

    const clientsView = render(
      <MemoryRouter>
        <ClientsWorkspacePage />
      </MemoryRouter>,
    );
    expect(screen.getByRole("tab", { name: "Bolalar" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Ota-onalar" })).toBeInTheDocument();
    clientsView.unmount();

    const cashView = render(
      <MemoryRouter>
        <CashPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole("tab", { name: "To‘lovlar" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Balanslar" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Qarzdorlar" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Pul harakatlari" })).toBeInTheDocument();
    cashView.unmount();
  });
});
