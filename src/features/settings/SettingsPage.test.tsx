import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useStore } from "@/store";
import { SettingsPage } from "./SettingsPage";
import { api } from "@/services/api";

const originalUpdate = useStore.getState().updateClinicSettings;
const initialSettings = { clinicName: "", phone: "", address: "", workStart: "08:00", workEnd: "18:00" };

beforeEach(() => useStore.setState({ clinicSettings: initialSettings }));
afterEach(() => { useStore.setState({ updateClinicSettings: originalUpdate }); vi.restoreAllMocks(); });

describe("Settings server hydration and draft preservation", () => {
  it("shows server settings loaded after the form mounts", () => {
    render(<SettingsPage />);
    act(() => useStore.setState({ clinicSettings: { ...initialSettings, clinicName: "Serverdagi markaz", phone: "+998901234567" } }));
    expect(screen.getByRole("textbox", { name: "Markaz nomi" })).toHaveValue("Serverdagi markaz");
    expect(screen.getByRole("textbox", { name: "Telefon" })).toHaveValue("+998901234567");
  });

  it("preserves an edited draft when a background refresh arrives", () => {
    render(<SettingsPage />);
    fireEvent.change(screen.getByRole("textbox", { name: "Markaz nomi" }), { target: { value: "Tahrirlangan nom" } });
    act(() => useStore.setState({ clinicSettings: { ...initialSettings, clinicName: "Serverdagi markaz" } }));
    expect(screen.getByRole("textbox", { name: "Markaz nomi" })).toHaveValue("Tahrirlangan nom");
  });

  it("keeps form values after a failed server save", async () => {
    const save = vi.fn().mockRejectedValue(new Error("Sozlamalar saqlanmadi"));
    useStore.setState({ updateClinicSettings: save });
    render(<SettingsPage />);
    fireEvent.change(screen.getByRole("textbox", { name: "Markaz nomi" }), { target: { value: "Yangi markaz" } });
    fireEvent.click(screen.getByRole("button", { name: "Saqlash" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Sozlamalar saqlanmadi");
    expect(screen.getByRole("textbox", { name: "Markaz nomi" })).toHaveValue("Yangi markaz");
    expect(save).toHaveBeenCalledWith({ ...initialSettings, clinicName: "Yangi markaz" });
  });

  it("omits blank optional settings that the backend DTO rejects", async () => {
    const update = vi.spyOn(api.platform, "updateSettings").mockResolvedValue({});
    await originalUpdate({ ...initialSettings, clinicName: "Yangi markaz" });
    expect(update).toHaveBeenCalledWith({ centerName: "Yangi markaz", workingHours: { start: "08:00", end: "18:00" } });
  });

  it("does not pretend saved contact details were cleared when the API cannot clear them", () => {
    const update = vi.fn();
    useStore.setState({ clinicSettings: { ...initialSettings, clinicName: "Markaz", phone: "+998901234567" }, updateClinicSettings: update });
    render(<SettingsPage />);
    fireEvent.change(screen.getByRole("textbox", { name: "Telefon" }), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Saqlash" }));
    expect(screen.getByRole("alert")).toHaveTextContent("bo‘shatish serverda qo‘llab-quvvatlanmaydi");
    expect(update).not.toHaveBeenCalled();
  });
});
