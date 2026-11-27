import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { useStore } from "@/store";
import { owner, parent } from "@/test/clinicFixtures";
import { Sidebar } from "./Sidebar";

describe("Sidebar single-masseuse & consolidated parent navigation", () => {
  it("gives the owner the simplified 7 navigation sections", () => {
    useStore.setState({
      currentUser: owner,
      notifications: [],
      notificationsUnreadCount: 0,
      sidebarCollapsed: false,
    });
    render(
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>,
    );
    const links = screen
      .getAllByRole("link")
      .filter((link) =>
        link.getAttribute("href")?.startsWith("/dashboard/super-admin"),
      );
    expect(links.map((link) => link.textContent)).toEqual([
      "Bosh sahifa",
      "Mijozlar",
      "Qabul va davomat",
      "Xizmatlar",
      "Kassa",
      "Hisobotlar",
      "Sozlamalar",
    ]);
  });

  it("consolidates parent finance links and shows server unread badge", () => {
    useStore.setState({
      currentUser: parent,
      notifications: [],
      notificationsUnreadCount: 4,
      sidebarCollapsed: false,
    });
    render(
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>,
    );
    const links = screen
      .getAllByRole("link")
      .filter((link) =>
        link.getAttribute("href")?.startsWith("/dashboard/parent"),
      );
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/dashboard/parent",
      "/dashboard/parent/children",
      "/dashboard/parent/progress",
      "/dashboard/parent/balance",
      "/dashboard/parent/notifications",
      "/dashboard/parent/profile",
    ]);
    expect(screen.getByText("4")).toBeInTheDocument();
  });
});
