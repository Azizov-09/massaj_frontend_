import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, ApiError } from "@/services/api";
import { useStore } from "./index";
import { owner, parent, workflowContract } from "@/test/clinicFixtures";
import type { Notification, Transaction } from "@/types";

const notification: Notification = {
  id: "notification", userId: owner.id, type: "system", title: "Xabar",
  message: "Xabar matni", isRead: false, createdAt: "2026-12-12T05:00:00Z",
};
const paymentInput = {
  parentId: parent.id, amount: 100000, method: "CASH" as const,
  date: "2026-12-12T05:00:00Z", createdBy: owner.id, idempotencyKey: "test-payment-key",
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}

describe("Server-confirmed store mutations and session isolation", () => {
  beforeEach(() => {
    api.invalidateSession();
    api.workflow.configure(workflowContract);
    useStore.setState({
      currentUser: owner, isAuthenticated: true, notifications: [notification],
      notificationsUnreadCount: 1, parents: [parent], transactions: [], payments: [],
      parentAccounts: {}, dataError: null, toasts: [],
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    api.workflow.configure(null);
  });

  it.each([true, false])("waits for the read=%s PATCH and coalesces duplicate submissions", async (isRead) => {
    useStore.setState({ notifications: [{ ...notification, isRead: !isRead }], notificationsUnreadCount: isRead ? 1 : 0 });
    const response = deferred<void>();
    const request = vi.spyOn(api.platform, isRead ? "markNotificationRead" : "markNotificationUnread").mockReturnValue(response.promise);
    const action = isRead ? useStore.getState().markNotificationRead : useStore.getState().markNotificationUnread;
    const first = action(notification.id);
    const second = action(notification.id);
    expect(request).toHaveBeenCalledTimes(1);
    expect(useStore.getState().notifications[0].isRead).toBe(!isRead);
    response.resolve();
    await expect(first).resolves.toBe(true);
    await expect(second).resolves.toBe(true);
    expect(useStore.getState().notifications[0].isRead).toBe(isRead);
    expect(useStore.getState().notificationsUnreadCount).toBe(isRead ? 0 : 1);
  });

  it.each([true, false])("preserves notification state/counter after a rejected read=%s PATCH", async (isRead) => {
    useStore.setState({ notifications: [{ ...notification, isRead: !isRead }], notificationsUnreadCount: isRead ? 1 : 0 });
    vi.spyOn(api.platform, isRead ? "markNotificationRead" : "markNotificationUnread")
      .mockRejectedValue(new ApiError("Bu amal uchun ruxsatingiz yo‘q.", 403));
    const action = isRead ? useStore.getState().markNotificationRead : useStore.getState().markNotificationUnread;
    await expect(action(notification.id)).resolves.toBe(false);
    expect(useStore.getState().notifications[0].isRead).toBe(!isRead);
    expect(useStore.getState().notificationsUnreadCount).toBe(isRead ? 1 : 0);
    expect(useStore.getState().toasts).toEqual([expect.objectContaining({ type: "error", description: "Bu amal uchun ruxsatingiz yo‘q." })]);
  });

  it.each(["resolve", "reject"] as const)("ignores old notification %s after a session switch", async (outcome) => {
    const response = deferred<void>();
    vi.spyOn(api.platform, "markNotificationRead").mockReturnValue(response.promise);
    const pending = useStore.getState().markNotificationRead(notification.id);
    api.invalidateSession();
    useStore.setState({ currentUser: parent, notifications: [{ ...notification, userId: parent.id }] });
    if (outcome === "resolve") response.resolve();
    else response.reject(new Error("Old session failure"));
    await expect(pending).resolves.toBe(false);
    expect(useStore.getState().notifications[0].isRead).toBe(false);
    expect(useStore.getState().notificationsUnreadCount).toBe(1);
    expect(useStore.getState().toasts).toHaveLength(0);
  });

  it.each([undefined, "", "Password123"])("rejects parent creation without an explicit valid password (%s)", async (password) => {
    const create = vi.spyOn(api.parents, "create");
    await expect(useStore.getState().createParent({ fullName: parent.fullName, phone: parent.phone, role: "PARENT" }, password))
      .rejects.toThrow("Parol kamida 12 ta belgi");
    expect(create).not.toHaveBeenCalled();
  });

  it("forwards the caller's valid password unchanged", async () => {
    const create = vi.spyOn(api.parents, "create").mockResolvedValue(parent);
    const password = " CallerPassword123 ";
    await useStore.getState().createParent({ fullName: parent.fullName, phone: parent.phone, role: "PARENT" }, password);
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ password }));
  });

  it("preserves an archived parent and permission error without a second activation mutation", async () => {
    useStore.setState({ parents: [{ ...parent, status: "ARCHIVED" }] });
    const permission = new ApiError("Bu amal uchun ruxsatingiz yo‘q.", 403);
    const restore = vi.spyOn(api.parents, "restore").mockRejectedValue(permission);
    const activate = vi.spyOn(api.parents, "activate");
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(useStore.getState().updateParent(parent.id, { status: "ACTIVE" })).rejects.toBe(permission);
    expect(restore).toHaveBeenCalledTimes(1);
    expect(activate).not.toHaveBeenCalled();
    expect(useStore.getState().parents[0].status).toBe("ARCHIVED");
  });

  it.each(["resolve", "reject", "same-user-new-session"] as const)("does not publish a previous session's payment journal (%s)", async (outcome) => {
    vi.spyOn(api.workflow, "topUp").mockResolvedValue({
      payment: { id: "payment", parentId: parent.id, amount: 100000, method: "CASH", paidAt: paymentInput.date },
      parentAccount: { parentId: parent.id, balance: 100000, debt: 0 },
    });
    const journal = deferred<Transaction[]>();
    const request = vi.spyOn(api.finance, "getTransactions").mockReturnValue(journal.promise);
    const pending = useStore.getState().recordPayment(paymentInput);
    const rejected = expect(pending).rejects.toThrow("Sessiya o‘zgardi");
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    api.invalidateSession();
    useStore.setState({ currentUser: outcome === "same-user-new-session" ? owner : parent, transactions: [], payments: [], parentAccounts: {}, dataError: null });
    if (outcome === "reject") journal.reject(new Error("Old journal failure"));
    else journal.resolve([{ id: "old-financial-row" } as Transaction]);
    await rejected;
    expect(useStore.getState().transactions).toHaveLength(0);
    expect(useStore.getState().dataError).toBeNull();
  });
});
