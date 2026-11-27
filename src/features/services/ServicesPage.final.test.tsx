import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useStore } from "@/store";
import { ServicesPage } from "./ServicesPage";
import { owner } from "@/test/clinicFixtures";
import { api } from "@/services/api";

describe("ServicesPage API payload & double-click safety", () => {
  beforeEach(() => {
    useStore.setState({
      currentUser: owner,
      services: [],
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("omits empty description and fake status when creating a service, and guards double submit", async () => {
    let resolveCreate!: (val: any) => void;
    const apiCreateSpy = vi.spyOn(api.services, "create").mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveCreate = resolve;
        }),
    );

    render(<ServicesPage />);
    fireEvent.click(screen.getByRole("button", { name: "Xizmat qo‘shish" }));
    fireEvent.change(screen.getByLabelText(/Xizmat nomi/), {
      target: { value: "Bolalar massaji" },
    });
    fireEvent.change(screen.getByLabelText(/Bir seans narxi/), {
      target: { value: "120000" },
    });

    const saveBtn = screen.getByRole("button", { name: "Saqlash" });
    fireEvent.click(saveBtn);
    fireEvent.click(saveBtn);

    expect(apiCreateSpy).toHaveBeenCalledTimes(1);
    expect(apiCreateSpy).toHaveBeenCalledWith({
      name: "Bolalar massaji",
      durationMinutes: 30,
      price: 120000,
    });

    resolveCreate({
      id: "svc-new-1",
      name: "Bolalar massaji",
      description: "",
      durationMinutes: 30,
      price: 120000,
      status: "ACTIVE",
      createdAt: "2026-11-27T00:00:00.000Z",
    });

    await waitFor(() =>
      expect(screen.getByText("Bolalar massaji")).toBeInTheDocument(),
    );
  });
});
