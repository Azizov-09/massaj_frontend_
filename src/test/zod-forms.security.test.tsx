import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LoginPage } from "@/features/auth/LoginPage";
import { CreateParentForm } from "@/features/parents/CreateParentForm";
import { useStore } from "@/store";
import { parent } from "@/test/clinicFixtures";

const originalLogin = useStore.getState().login;
const originalCreateParent = useStore.getState().createParent;
const login = vi.fn<typeof originalLogin>();
const createParent = vi.fn<typeof originalCreateParent>();

function change(label: RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label, { selector: "input, textarea" }), {
    target: { value },
  });
}

function renderParentForm() {
  const onSuccess = vi.fn();
  render(<CreateParentForm onSuccess={onSuccess} onCancel={vi.fn()} />);
  change(/To'liq ism/, "Al");
  change(/Telefon raqam/, "+998901234567");
  change(/Kirish paroli/, "Abcdefghijk1");
  return onSuccess;
}

beforeEach(() => {
  login.mockReset().mockResolvedValue({ success: false, error: "Hisob topilmadi" });
  createParent.mockReset().mockResolvedValue(parent);
  useStore.setState({ login, createParent });
});

afterEach(() => {
  cleanup();
  useStore.setState({ login: originalLogin, createParent: originalCreateParent });
});

// Exercise the real schemas through React Hook Form and the installed resolver.
// The same cases run against v3 before migration and v4 after migration.
describe("Zod form validation compatibility", () => {
  it.each([
    { phone: "", password: "", label: "empty values" },
    { phone: "12", password: "", label: "invalid phone and empty password" },
  ])("keeps login errors and blocks $label", async ({ phone, password }) => {
    render(<MemoryRouter><LoginPage /></MemoryRouter>);
    change(/Telefon raqami/, phone);
    change(/^Parol/, password);
    fireEvent.click(screen.getByRole("button", { name: "Kirish" }));

    expect(await screen.findByText("Telefon raqamini kiriting. Misol: +998 90 123 45 67")).toBeInTheDocument();
    expect(screen.getByText("Parolni kiriting")).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
  });

  it.each([true, false])("keeps minimum login values and rememberMe=%s out of the API arguments", async (rememberMe) => {
    render(<MemoryRouter><LoginPage /></MemoryRouter>);
    change(/Telefon raqami/, "901234567");
    change(/^Parol/, "1");
    const checkbox = screen.getByRole("checkbox");
    expect(checkbox).toBeChecked();
    if (!rememberMe) fireEvent.click(checkbox);
    fireEvent.click(screen.getByRole("button", { name: "Kirish" }));

    expect(await screen.findByText("Hisob topilmadi")).toBeInTheDocument();
    expect(login).toHaveBeenCalledExactlyOnceWith("901234567", "1");
    expect(screen.getByLabelText(/Telefon raqami/)).toHaveValue("901234567");
    expect(screen.getByLabelText(/^Parol/, { selector: "input" })).toHaveValue("1");
    expect(checkbox).toHaveProperty("checked", rememberMe);
  });

  it.each([
    { label: /To'liq ism/, value: "A", message: "Ism kamida 2 ta belgi" },
    { label: /Telefon raqam/, value: "12345678", message: "Telefon raqam noto‘g‘ri. Misol: +998 90 123 45 67" },
    { label: /Telefon raqam/, value: "abcdefghijk", message: "Telefon raqam noto‘g‘ri. Misol: +998 90 123 45 67" },
    { label: /To'liq ism/, value: " ", message: "Ism kamida 2 ta belgi" },
    { label: /To'liq ism/, value: "A".repeat(161), message: "Ism 160 ta belgidan oshmasligi kerak" },
    { label: /Manzil/, value: "A".repeat(501), message: "Manzil 500 ta belgidan oshmasligi kerak" },
    { label: /Izoh/, value: "A".repeat(1001), message: "Izoh 1000 ta belgidan oshmasligi kerak" },
    { label: /Kirish paroli/, value: "Abc1".repeat(33), message: "Parol 128 ta belgidan oshmasligi kerak" },
    { label: /Kirish paroli/, value: "Abcdefghij1", message: "Parol kamida 12 ta belgidan iborat bo'lishi shart" },
    { label: /Kirish paroli/, value: "abcdefghijk1", message: "Kamida 1 ta katta harf (A-Z) bo'lishi shart" },
    { label: /Kirish paroli/, value: "ABCDEFGHIJK1", message: "Kamida 1 ta kichik harf (a-z) bo'lishi shart" },
    { label: /Kirish paroli/, value: "Abcdefghijkl", message: "Kamida 1 ta raqam (0-9) bo'lishi shart" },
  ])("keeps parent field error: $message", async ({ label, value, message }) => {
    const onSuccess = renderParentForm();
    change(label, value);
    fireEvent.click(screen.getByRole("button", { name: "Saqlash" }));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(createParent).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it("accepts parent minimum lengths and omits blank optional fields", async () => {
    const onSuccess = renderParentForm();
    change(/Manzil/, "   ");
    change(/Izoh/, "   ");
    fireEvent.click(screen.getByRole("button", { name: "Saqlash" }));

    await waitFor(() => expect(onSuccess).toHaveBeenCalledOnce());
    expect(createParent).toHaveBeenCalledExactlyOnceWith(
      { fullName: "Al", phone: "+998901234567", role: "PARENT" },
      "Abcdefghijk1",
    );
  });

  it("keeps trimmed parent payload fields and the separate untrimmed password", async () => {
    const onSuccess = renderParentForm();
    change(/To'liq ism/, "  Ali Valiyev  ");
    change(/Telefon raqam/, "  +998901234567  ");
    change(/Kirish paroli/, " Abcdefghijk1 ");
    change(/Manzil/, "  Toshkent  ");
    change(/Izoh/, "  Ertalab qulay  ");
    fireEvent.click(screen.getByRole("button", { name: "Saqlash" }));

    await waitFor(() => expect(onSuccess).toHaveBeenCalledOnce());
    expect(createParent).toHaveBeenCalledExactlyOnceWith(
      { fullName: "Ali Valiyev", phone: "+998901234567", address: "Toshkent", notes: "Ertalab qulay", role: "PARENT" },
      " Abcdefghijk1 ",
    );
  });
});
