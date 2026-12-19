import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, it, expect, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { useStore } from "@/store";
import { parent, child, sibling, appointment } from "@/test/clinicFixtures";
import { ParentDashboard } from "./ParentDashboard";
afterEach(() => vi.useRealTimers());
beforeEach(() =>
  useStore.setState({
    currentUser: parent,
    children: [child, { ...sibling, parentId: "foreign" }],
    appointments: [],
    attendance: [],
    progressNotes: [],
    parentAccounts: {},
  }),
);
it("shows only the parent children and no management or booking controls", () => {
  render(
    <MemoryRouter>
      <ParentDashboard />
    </MemoryRouter>,
  );
  expect(
    screen.getByRole("heading", { name: child.fullName }),
  ).toBeInTheDocument();
  expect(screen.queryByText(sibling.fullName)).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: /Keldi|Saqlash|Qabulga/ }),
  ).not.toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: /Xizmatlar va seanslarni/ }),
  ).toHaveAttribute("href", "/dashboard/parent/children?childId=child");
});
it("uses the server wallet and does not derive a fake zero from absent transactions", () => {
  render(
    <MemoryRouter>
      <ParentDashboard />
    </MemoryRouter>,
  );
  expect(screen.getAllByText("Tasdiqlanmagan")).toHaveLength(2);
});

it("shows upcoming active appointments by the center date and excludes no-shows and past dates", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-17T23:30:00Z")); // Already 18 December in Tashkent.
  useStore.setState({
    appointments: [
      { ...appointment, id: "old", date: "2026-12-17", serviceName: "O‘tgan qabul" },
      { ...appointment, id: "next", date: "2026-12-18", status: "CONFIRMED", serviceName: "Bugungi qabul" },
      { ...appointment, id: "missed", date: "2026-12-18", status: "NO_SHOW", serviceName: "Kelinmagan qabul" },
      { ...appointment, id: "foreign", childId: sibling.id, date: "2026-12-19", serviceName: "Boshqa oila qabuli" },
    ],
  });
  render(<MemoryRouter><ParentDashboard /></MemoryRouter>);
  expect(screen.getByText(/Bugungi qabul/)).toBeInTheDocument();
  expect(screen.queryByText(/O‘tgan qabul|Kelinmagan qabul|Boshqa oila qabuli/)).not.toBeInTheDocument();
});
