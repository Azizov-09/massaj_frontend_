import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { AssessmentsPage } from "@/features/assessments/AssessmentsPage";
import { ActivityLogsPage } from "@/features/activity-logs/ActivityLogsPage";
import { useStore } from "@/store";
import { owner } from "@/test/clinicFixtures";

describe("Clinical nullable scores & System ActivityLog UI (B.8 & B.9)", () => {
  beforeEach(() => {
    useStore.setState({
      currentUser: owner,
      isAuthenticated: true,
      children: [
        {
          id: "c-null-1",
          fullName: "Temur Alimov",
          dateOfBirth: "2020-01-01",
          gender: "MALE",
          parentId: "p-1",
          status: "ACTIVE",
          createdAt: "2026-11-25T10:00:00.000Z",
        },
      ],
      specialists: [],
      assessments: [
        {
          id: "asmnt-null-1",
          childId: "c-null-1",
          specialistId: "s-1",
          specialistName: "Dr. Karim",
          scores: {
            movement: null,
            coordination: null,
            flexibility: null,
            activityTolerance: null,
            sessionResponse: null,
          },
          legacyText: {
            movement: "Faol",
            coordination: null,
            flexibility: null,
            activityTolerance: null,
            sessionResponse: null,
          },
          professionalObservation: "Eski matnli baholash",
          date: "2026-11-25",
          createdAt: "2026-11-25T10:00:00.000Z",
        },
      ],
      activityLogs: [
        {
          id: "log-sys-1",
          actorId: null,
          actorName: null,
          actorRole: null,
          action: "CLEANUP",
          entity: "UserSession",
          entityId: null,
          description: "Muddati o'tgan sessiyalar tozalandi",
          timestamp: "2026-11-25T10:00:00.000Z",
        },
      ],
    });
  });

  it("renders \"ma'lumot yo'q\" instead of fake score 3 when assessment scores are null", () => {
    render(
      <MemoryRouter>
        <AssessmentsPage />
      </MemoryRouter>,
    );

    expect(screen.getAllByText("ma'lumot yo'q").length).toBeGreaterThan(0);
    expect(screen.queryByText(/3\s*\/\s*5\.0/)).not.toBeInTheDocument();
  });

  it("renders Tizim instead of Sistema or ADMIN when ActivityLog actor fields are null", () => {
    render(
      <MemoryRouter>
        <ActivityLogsPage />
      </MemoryRouter>,
    );

    expect(screen.getByText("Tizim")).toBeInTheDocument();
    expect(screen.queryByText("Sistema")).not.toBeInTheDocument();
    expect(screen.queryByText("ADMIN")).not.toBeInTheDocument();
  });
});
