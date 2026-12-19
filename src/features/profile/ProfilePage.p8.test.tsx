import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/services/api";
import { useStore } from "@/store";
import { ProfilePage } from "./ProfilePage";

describe("ProfilePage (PATCH /auth/me & currentPassword phone protection)", () => {
  beforeEach(() => {
    useStore.setState({
      currentUser: {
        id: "auth-owner-1",
        authUserId: "auth-owner-1",
        fullName: "Markaz Egasi",
        phone: "+998901234567",
        role: "SUPER_ADMIN",
        status: "ACTIVE",
        createdAt: "2026-01-01T00:00:00.000Z",
        specialistId: null,
        specialistLinkCode: "OWNER_SPECIALIST_LINK_REQUIRED",
      },
      isAuthenticated: true,
      parents: [],
      toasts: [],
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("displays OWNER_SPECIALIST_LINK_REQUIRED warning and sends fullName-only PATCH /auth/me without password", async () => {
    const updateMeSpy = vi.spyOn(api.auth, "updateMe").mockResolvedValue({
      id: "auth-owner-1",
      authUserId: "auth-owner-1",
      fullName: "Yangilangan Ism",
      phone: "+998901234567",
      role: "SUPER_ADMIN",
      status: "ACTIVE",
      specialistId: null,
      specialistLinkCode: "OWNER_SPECIALIST_LINK_REQUIRED",
    });

    render(
      <MemoryRouter>
        <ProfilePage />
      </MemoryRouter>,
    );

    expect(
      screen.getByText(/OWNER_SPECIALIST_LINK_REQUIRED/),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("To‘liq ism"), {
      target: { value: "Yangilangan Ism" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Saqlash" }));

    await waitFor(() =>
      expect(updateMeSpy).toHaveBeenCalledWith({
        fullName: "Yangilangan Ism",
      }),
    );
    expect(useStore.getState().isAuthenticated).toBe(true);
  });

  it("requires currentPassword when phone changes, closes session and triggers logout so user re-logs in cleanly", async () => {
    const logoutSpy = vi.spyOn(api.auth, "logout").mockResolvedValue(undefined);
    const updateMeSpy = vi.spyOn(api.auth, "updateMe").mockResolvedValue({
      id: "auth-owner-1",
      authUserId: "auth-owner-1",
      fullName: "Markaz Egasi",
      phone: "+998909876543",
      role: "SUPER_ADMIN",
      status: "ACTIVE",
    });

    render(
      <MemoryRouter>
        <ProfilePage />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText("Telefon raqam"), {
      target: { value: "+998909876543" },
    });

    expect(
      screen.getByText(/barcha faol sessiyalar yopiladi/i),
    ).toBeInTheDocument();

    const passwordInput = screen.getByLabelText(
      /Telefonni tasdiqlash uchun joriy parol/i,
    );
    expect(passwordInput).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Saqlash" }));
    expect(
      await screen.findByText(/joriy parolingizni kiriting/i),
    ).toBeInTheDocument();
    expect(updateMeSpy).not.toHaveBeenCalled();

    fireEvent.change(passwordInput, { target: { value: "CurrentPass!123" } });
    fireEvent.click(screen.getByRole("button", { name: "Saqlash" }));

    await waitFor(() =>
      expect(updateMeSpy).toHaveBeenCalledWith({
        fullName: "Markaz Egasi",
        phone: "+998909876543",
        currentPassword: "CurrentPass!123",
      }),
    );
    await waitFor(() => {
      expect(logoutSpy).toHaveBeenCalledTimes(1);
      expect(useStore.getState().isAuthenticated).toBe(false);
    });
  });

  it("treats a local representation of the saved phone as unchanged", async () => {
    const update = vi.spyOn(api.auth, "updateMe").mockResolvedValue({
      ...useStore.getState().currentUser!,
    });
    const logout = vi.spyOn(api.auth, "logout").mockResolvedValue(undefined);
    render(<MemoryRouter><ProfilePage /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText("Telefon raqam"), { target: { value: "90 123 45 67" } });
    expect(screen.queryByLabelText(/Telefonni tasdiqlash/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Saqlash" }));
    await waitFor(() => expect(update).toHaveBeenCalledWith({ fullName: "Markaz Egasi" }));
    expect(logout).not.toHaveBeenCalled();
  });

  it("rejects invalid profile DTO values before calling the API", () => {
    const update = vi.spyOn(api.auth, "updateMe");
    render(<MemoryRouter><ProfilePage /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText("To‘liq ism"), { target: { value: "A" } });
    fireEvent.click(screen.getByRole("button", { name: "Saqlash" }));
    expect(screen.getByRole("alert")).toHaveTextContent("2 tadan 160 tagacha");
    expect(update).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("To‘liq ism"), { target: { value: "Markaz Egasi" } });
    fireEvent.change(screen.getByLabelText("Telefon raqam"), { target: { value: "invalid901234567" } });
    fireEvent.click(screen.getByRole("button", { name: "Saqlash" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Telefon raqamini tekshiring");
    expect(update).not.toHaveBeenCalled();
  });
});
