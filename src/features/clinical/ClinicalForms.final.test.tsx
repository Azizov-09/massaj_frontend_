import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AssessmentsPage } from "@/features/assessments/AssessmentsPage";
import { ProgressPage } from "@/features/progress/ProgressPage";
import { useStore } from "@/store";
import { child, owner, parent, sibling } from "@/test/clinicFixtures";

const originalAssessment = useStore.getState().createAssessment;
const originalProgress = useStore.getState().createProgressNote;
const saveAssessment = vi.fn<typeof originalAssessment>();
const saveProgress = vi.fn<typeof originalProgress>();

beforeEach(() => {
  saveAssessment.mockReset().mockResolvedValue({ id: "new-assessment" } as never);
  saveProgress.mockReset().mockResolvedValue({ id: "new-progress" } as never);
  useStore.setState({
    currentUser: owner,
    children: [child, { ...sibling, parentId: "foreign" }],
    specialists: [],
    parents: [parent],
    assessments: [],
    progressNotes: [],
    createAssessment: saveAssessment,
    createProgressNote: saveProgress,
  });
});

afterEach(() => useStore.setState({
  createAssessment: originalAssessment,
  createProgressNote: originalProgress,
}));

function openAssessment() {
  render(<MemoryRouter><AssessmentsPage childId={child.id} /></MemoryRouter>);
  fireEvent.click(screen.getByRole("button", { name: /Yangi baholash/ }));
}

function openProgress() {
  render(<MemoryRouter><ProgressPage childId={child.id} /></MemoryRouter>);
  fireEvent.click(screen.getByRole("button", { name: /Yangi qayd/ }));
}

describe("Clinical form DTO boundaries", () => {
  it("rejects an assessment beyond the DTO 5000-character limit without a request", () => {
    openAssessment();
    const observation = screen.getByLabelText(/Professional kuzatuv va xulosa/);
    expect(observation).toHaveAttribute("maxlength", "5000");
    fireEvent.change(observation, { target: { value: "A".repeat(5001) } });
    fireEvent.click(screen.getByRole("button", { name: "Baholashni saqlash" }));
    expect(screen.getByRole("alert")).toHaveTextContent("5000 ta belgidan oshmasligi kerak");
    expect(saveAssessment).not.toHaveBeenCalled();
  });

  it("saves the exact assessment limit and the linked Super Admin specialist", async () => {
    openAssessment();
    fireEvent.change(screen.getByLabelText(/Professional kuzatuv va xulosa/), {
      target: { value: "A".repeat(5000) },
    });
    fireEvent.click(screen.getByRole("button", { name: "Baholashni saqlash" }));
    await waitFor(() => expect(saveAssessment).toHaveBeenCalledOnce());
    expect(saveAssessment).toHaveBeenCalledWith(expect.objectContaining({
      childId: child.id,
      specialistId: owner.specialistId,
      professionalObservation: "A".repeat(5000),
    }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("validates the final progress text including the recommendation separator", () => {
    openProgress();
    fireEvent.change(screen.getByLabelText(/Kuzatuv qaydi yoki muolaja dinamikasi/), {
      target: { value: "A".repeat(4990) },
    });
    fireEvent.change(screen.getByLabelText(/Ota-ona uchun uy sharoitidagi mashq/), {
      target: { value: "Mashqlar" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Saqlash" }));
    expect(screen.getByRole("alert")).toHaveTextContent("birgalikda 5000 ta belgidan oshmasligi kerak");
    expect(saveProgress).not.toHaveBeenCalled();
  });

  it("keeps failed clinical notes available for correction and retry", async () => {
    saveProgress.mockRejectedValueOnce(new Error("Vaqtincha ulanish xatosi"));
    openProgress();
    const note = screen.getByLabelText(/Kuzatuv qaydi yoki muolaja dinamikasi/);
    fireEvent.change(note, { target: { value: "Harakatlar yaxshilandi." } });
    fireEvent.click(screen.getByRole("button", { name: "Saqlash" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Vaqtincha ulanish xatosi");
    expect(note).toHaveValue("Harakatlar yaxshilandi.");
    fireEvent.click(screen.getByRole("button", { name: "Saqlash" }));
    await waitFor(() => expect(saveProgress).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it.each([AssessmentsPage, ProgressPage])("keeps clinical creation unavailable without specialist linkage", (Page) => {
    useStore.setState({ currentUser: { ...owner, specialistId: undefined } });
    render(<MemoryRouter><Page childId={child.id} /></MemoryRouter>);
    expect(screen.queryByRole("button", { name: /Yangi baholash|Yangi qayd/ })).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/mutaxassis/i);
  });
});
