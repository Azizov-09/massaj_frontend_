import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useStore } from "@/store";
import { ServicesPage } from "./ServicesPage";
import { owner, service } from "@/test/clinicFixtures";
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

  it("lets zero price and duration be cleared, then submits numeric boundary values", async () => {
    const create = vi.spyOn(api.services, "create").mockResolvedValue(service);
    render(<ServicesPage />);
    fireEvent.click(screen.getByRole("button", { name: "Xizmat qo‘shish" }));
    fireEvent.change(screen.getByLabelText(/Xizmat nomi/), { target: { value: "Massaj" } });
    const price = screen.getByRole("spinbutton", { name: /Bir seans narxi/ });
    const duration = screen.getByRole("spinbutton", { name: /Davomiyligi/ });
    fireEvent.change(price, { target: { value: "" } });
    fireEvent.change(duration, { target: { value: "" } });
    expect(price).toHaveValue(null);
    expect(duration).toHaveValue(null);
    fireEvent.submit(price.closest("form")!);
    expect(create).not.toHaveBeenCalled();
    fireEvent.change(price, { target: { value: "0" } });
    fireEvent.change(duration, { target: { value: "480" } });
    fireEvent.click(screen.getByRole("button", { name: "Saqlash" }));
    await waitFor(() => expect(create).toHaveBeenCalledWith({ name: "Massaj", durationMinutes: 480, price: 0 }));
  });

  it.each([
    { field: /Xizmat nomi/, value: "A" },
    { field: /Xizmat nomi/, value: "A".repeat(161) },
    { field: /Davomiyligi/, value: "481" },
    { field: /Davomiyligi/, value: "1.5" },
    { field: /Bir seans narxi/, value: "2000000001" },
    { field: /Bir seans narxi/, value: "-1" },
    { field: /Tavsif/, value: "A".repeat(5001) },
  ])("blocks values outside service DTO limits: $field $value", ({ field, value }) => {
    const create = vi.spyOn(api.services, "create").mockResolvedValue(service);
    render(<ServicesPage />);
    fireEvent.click(screen.getByRole("button", { name: "Xizmat qo‘shish" }));
    fireEvent.change(screen.getByLabelText(/Xizmat nomi/), { target: { value: "Massaj" } });
    fireEvent.change(screen.getByLabelText(field), { target: { value } });
    fireEvent.submit(screen.getByRole("button", { name: "Saqlash" }).closest("form")!);
    expect(screen.getByRole("alert")).toHaveTextContent("Nomi, davomiyligi va narxini tekshiring.");
    expect(create).not.toHaveBeenCalled();
  });
});
