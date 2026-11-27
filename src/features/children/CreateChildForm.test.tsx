import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { CreateChildForm } from "./CreateChildForm";
import { useStore } from "@/store";
import { api } from "@/services/api";
import { child, owner, parent } from "@/test/clinicFixtures";
const original = useStore.getState().createChild;
beforeEach(() => useStore.setState({ currentUser: owner, parents: [parent], children: [] }));
afterEach(() => {
  vi.restoreAllMocks();
  useStore.setState({ createChild: original });
});
it("creates a child without requiring a service or a specialist and returns the saved child", async () => {
  const create = vi.fn().mockResolvedValue(child),
    done = vi.fn();
  useStore.setState({ createChild: create });
  render(<CreateChildForm onSuccess={done} onCancel={vi.fn()} />);
  fireEvent.change(screen.getByLabelText(/To‘liq ism/), {
    target: { value: child.fullName },
  });
  fireEvent.change(screen.getByLabelText(/Tug‘ilgan sana/), {
    target: { value: child.dateOfBirth },
  });
  fireEvent.change(screen.getByRole("combobox", { name: "Ota-ona" }), {
    target: { value: parent.id },
  });
  fireEvent.click(screen.getByRole("button", { name: "Bolani saqlash" }));
  await waitFor(() => expect(done).toHaveBeenCalledWith(child));
  const sentArg = create.mock.calls[0][0];
  expect(sentArg).toMatchObject({ fullName: child.fullName, parentId: parent.id });
  expect(sentArg).not.toHaveProperty("address");
  expect(sentArg).not.toHaveProperty("notes");
  expect(sentArg).not.toHaveProperty("status");
  expect(screen.queryByText("Mutaxassis")).not.toBeInTheDocument();
});
it("supports single-word child name and omits empty optional fields in API DTO", async () => {
  const createApiSpy = vi.spyOn(api.children, "create").mockResolvedValue({
    ...child,
    id: "child-single-word",
    parentId: "",
    fullName: "Aziz",
    firstName: "Aziz",
    lastName: "",
  });
  const linkSpy = vi.spyOn(api.children, "linkParent").mockResolvedValue({});

  render(<CreateChildForm onSuccess={vi.fn()} onCancel={vi.fn()} defaultParentId={parent.id} />);
  fireEvent.change(screen.getByLabelText(/To‘liq ism/), {
    target: { value: "Aziz" },
  });
  fireEvent.change(screen.getByLabelText(/Tug‘ilgan sana/), {
    target: { value: "2021-04-12" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Bolani saqlash" }));

  await waitFor(() => expect(createApiSpy).toHaveBeenCalledTimes(1));
  expect(createApiSpy).toHaveBeenCalledWith({
    firstName: "Aziz",
    birthDate: "2021-04-12",
    gender: "MALE",
  });
  expect(linkSpy).toHaveBeenCalledWith("child-single-word", parent.id, {
    relationship: "Ota/Ona",
    isPrimary: true,
  });
});
it("retains entered information and shows an error when the backend rejects creation", async () => {
  useStore.setState({
    createChild: vi.fn().mockRejectedValue(new Error("Server javob bermadi")),
  });
  render(
    <CreateChildForm
      onSuccess={vi.fn()}
      onCancel={vi.fn()}
      defaultParentId={parent.id}
    />,
  );
  fireEvent.change(screen.getByLabelText(/To‘liq ism/), {
    target: { value: child.fullName },
  });
  fireEvent.change(screen.getByLabelText(/Tug‘ilgan sana/), {
    target: { value: child.dateOfBirth },
  });
  fireEvent.click(screen.getByRole("button", { name: "Bolani saqlash" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Server javob bermadi",
  );
  expect(screen.getByLabelText(/To‘liq ism/)).toHaveValue(child.fullName);
});
