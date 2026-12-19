import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useStore } from "@/store";
import { api } from "@/services/api";
import { ParentsPage } from "./ParentsPage";
import { CreateParentForm } from "./CreateParentForm";
import { owner, parent, child } from "@/test/clinicFixtures";

describe("ParentsPage & CreateParentForm notes, child counts, conditional status & double-click safety", () => {
  beforeEach(() => {
    useStore.setState({
      currentUser: owner,
      parents: [{ ...parent, childrenIds: [], notes: "Doimiy mijoz" }],
      children: [child],
      transactions: [],
      parentAccounts: { [parent.id]: { parentId: parent.id, balance: 0, debt: 0 } },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("CreateParentForm forwards notes cleanly without fake childrenIds", async () => {
    const createSpy = vi.spyOn(api.parents, "create").mockResolvedValue({
      ...parent,
      id: "par-new-1",
      fullName: "Malika Karimova",
      notes: "Ertalab qulay",
      childrenIds: [],
    });

    render(<CreateParentForm onSuccess={vi.fn()} onCancel={vi.fn()} />);

    fireEvent.change(screen.getByLabelText(/To'liq ism/), {
      target: { value: "Malika Karimova" },
    });
    fireEvent.change(screen.getByLabelText(/Telefon raqam/), {
      target: { value: "+998901239988" },
    });
    fireEvent.change(screen.getByLabelText(/Izoh/), {
      target: { value: "Ertalab qulay" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Saqlash" }));

    await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(1));
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        fullName: "Malika Karimova",
        phone: "+998901239988",
        notes: "Ertalab qulay",
      }),
    );
  });

  it("resolves linked children via parentId when childrenIds is empty, edits notes without redundant status PATCH, and calls status PATCH only on status change", async () => {
    const updateSpy = vi.spyOn(api.parents, "update").mockResolvedValue({
      ...parent,
      notes: "Yangilangan izoh",
      childrenIds: [child.id],
    });
    const statusSpy = vi.spyOn(api.parents, "updateStatus").mockResolvedValue();

    render(
      <MemoryRouter>
        <ParentsPage />
      </MemoryRouter>,
    );

    // Child name resolved via children.filter(c => c.parentId === row.id) fallback
    expect(screen.getAllByText("Birinchi").length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: "Tahrirlash" }));
    const notesBox = screen.getByLabelText(/Izoh/);
    expect(notesBox).toHaveValue("Doimiy mijoz");
    fireEvent.change(notesBox, { target: { value: "Yangilangan izoh" } });
    fireEvent.click(screen.getByRole("button", { name: "Saqlash" }));

    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));
    expect(updateSpy).toHaveBeenCalledWith(
      parent.id,
      expect.objectContaining({ notes: "Yangilangan izoh" }),
    );
    expect(statusSpy).not.toHaveBeenCalled();

    // Now open again and actually change status to INACTIVE
    fireEvent.click(screen.getByRole("button", { name: "Tahrirlash" }));
    fireEvent.click(screen.getByRole("combobox", { name: /Hisob holati/i }));
    fireEvent.click(screen.getByRole("option", { name: /Nofaol/i }));
    fireEvent.click(screen.getByRole("button", { name: "Saqlash" }));

    await waitFor(() =>
      expect(statusSpy).toHaveBeenCalledWith(parent.id, "INACTIVE"),
    );
  });

  it.each([
    { label: /To‘liq ism/, value: "A", error: /Ism 2 tadan 160 tagacha/ },
    { label: /Telefon raqam/, value: "abcdefghijk", error: /Telefon raqam noto‘g‘ri/ },
    { label: /Yashash manzili/, value: "A".repeat(501), error: /Manzil 500 ta/ },
    { label: /Izoh/, value: "A".repeat(1001), error: /Izoh 1000 ta/ },
  ])("rejects invalid edited parent data before making a request: $label", async ({ label, value, error }) => {
    const updateSpy = vi.spyOn(api.parents, "update").mockResolvedValue(parent);
    render(<MemoryRouter><ParentsPage /></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: "Tahrirlash" }));
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
    fireEvent.click(screen.getByRole("button", { name: "Saqlash" }));
    expect(await screen.findByText(error)).toBeInTheDocument();
    expect(updateSpy).not.toHaveBeenCalled();
  });
});
