import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ParentTransactionsPage } from "./ParentTransactionsPage";
import { PortalApi } from "@/services/api/portal";
import type { ApiClient } from "@/services/api/client";
import { api } from "@/services/api";
import { useStore } from "@/store";
import { parent } from "@/test/clinicFixtures";
import type { Transaction } from "@/types";

function transaction(id: string, parentId = parent.id): Transaction {
  return {
    id, parentId, type: "PAYMENT", direction: "IN", amount: 1000,
    description: `To‘lov ${id}`, date: "2026-12-18T05:00:00Z",
    createdAt: "2026-12-18T05:00:00Z", createdBy: "owner",
  };
}

beforeEach(() => {
  api.workflow.configure(null);
  useStore.setState({ currentUser: parent });
});
afterEach(() => vi.restoreAllMocks());

describe("Parent ledger completeness and access", () => {
  it("loads all pages of the standard parent endpoint when the optional workflow ledger is disabled", async () => {
    const get = vi.fn().mockImplementation((_path, params) => Promise.resolve({
      items: params.page === 1
        ? Array.from({ length: 100 }, (_, i) => transaction(String(i)))
        : [transaction("oldest-101")],
      meta: { page: params.page, limit: 100, total: 101, totalPages: 2 },
    }));
    const portal = new PortalApi({ get } as unknown as ApiClient);
    vi.spyOn(api.portal, "getMyTransactions").mockImplementation(() => portal.getMyTransactions());
    render(<ParentTransactionsPage />);
    expect(await screen.findByText("To‘lov oldest-101")).toBeInTheDocument();
    expect(get).toHaveBeenCalledTimes(2);
    expect(get).toHaveBeenLastCalledWith("/parent/my-transactions", { limit: 100, page: 2 });
  });

  it("does not show foreign-family transactions returned by the server", async () => {
    vi.spyOn(api.portal, "getMyTransactions").mockResolvedValue([transaction("foreign", "other-parent")]);
    render(<ParentTransactionsPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Hisob egasi tasdiqlanmadi.");
    expect(screen.queryByText("To‘lov foreign")).not.toBeInTheDocument();
  });

  it("retries a failed ledger read and shows the eventual server result", async () => {
    const get = vi.spyOn(api.portal, "getMyTransactions")
      .mockRejectedValueOnce(new Error("Tarmoq uzildi"))
      .mockResolvedValueOnce([transaction("recovered")]);
    render(<ParentTransactionsPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Tarmoq uzildi");
    fireEvent.click(screen.getByRole("button", { name: "Qayta urinish" }));
    expect(await screen.findByText("To‘lov recovered")).toBeInTheDocument();
    expect(get).toHaveBeenCalledTimes(2);
  });

  it("clears the old family's rows when the signed-in parent changes", async () => {
    const get = vi.spyOn(api.portal, "getMyTransactions").mockResolvedValueOnce([transaction("first-family")])
      .mockResolvedValueOnce([transaction("second-family", "next-parent")]);
    render(<ParentTransactionsPage />);
    expect(await screen.findByText("To‘lov first-family")).toBeInTheDocument();
    useStore.setState({ currentUser: { ...parent, id: "next-parent" } });
    expect(await screen.findByText("To‘lov second-family")).toBeInTheDocument();
    expect(screen.queryByText("To‘lov first-family")).not.toBeInTheDocument();
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });
});
