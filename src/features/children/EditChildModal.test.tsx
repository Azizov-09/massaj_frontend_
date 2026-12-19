import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { EditChildModal } from "./EditChildModal";
import { useStore } from "@/store";
import { child, owner, parent } from "@/test/clinicFixtures";

const original = useStore.getState().updateChild;
beforeEach(() => useStore.setState({ currentUser: owner, parents: [parent] }));
afterEach(() => useStore.setState({ updateChild: original }));

it("blocks blank, overlong and future child details before updating", () => {
  const update = vi.fn();
  useStore.setState({ updateChild: update });
  render(<EditChildModal child={child} isOpen onClose={vi.fn()} />);
  const name = screen.getByLabelText(/To‘liq ism/);
  const form = name.closest("form")!;
  fireEvent.change(name, { target: { value: "   " } });
  fireEvent.submit(form);
  expect(screen.getByRole("alert")).toHaveTextContent("Bola ismi");
  fireEvent.change(name, { target: { value: "A".repeat(101) } });
  fireEvent.submit(form);
  fireEvent.change(name, { target: { value: child.fullName } });
  fireEvent.change(screen.getByLabelText(/Tug‘ilgan sana/), { target: { value: "2099-01-01" } });
  fireEvent.submit(form);
  expect(update).not.toHaveBeenCalled();
});
