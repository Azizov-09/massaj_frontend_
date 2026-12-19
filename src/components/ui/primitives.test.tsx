import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Input, Textarea } from "./primitives";

describe("Accessible form field associations", () => {
  it("keeps repeated labels unique across forms and associates each error with its field", () => {
    render(
      <>
        <Input label="Telefon" error="Birinchi raqamni tekshiring" />
        <Input label="Telefon" error="Ikkinchi raqamni tekshiring" />
        <Textarea label="Izoh" error="Birinchi izohni tekshiring" />
        <Textarea label="Izoh" hint="Ikkinchi izoh ixtiyoriy" />
      </>,
    );

    const phones = screen.getAllByRole("textbox", { name: "Telefon" });
    expect(phones[0].id).not.toBe(phones[1].id);
    expect(phones[0]).toHaveAccessibleDescription("Birinchi raqamni tekshiring");
    expect(phones[1]).toHaveAccessibleDescription("Ikkinchi raqamni tekshiring");
    const notes = screen.getAllByRole("textbox", { name: "Izoh" });
    expect(notes[0].id).not.toBe(notes[1].id);
    expect(notes[0]).toHaveAccessibleDescription("Birinchi izohni tekshiring");
    expect(notes[0]).toHaveAttribute("aria-invalid", "true");
    expect(notes[1]).toHaveAccessibleDescription("Ikkinchi izoh ixtiyoriy");
    expect(screen.getAllByRole("alert")).toHaveLength(3);
  });

  it("preserves explicit IDs and updates the accessible description after validation", () => {
    const { rerender } = render(<Textarea id="clinical-note" label="Kuzatuv" hint="Belgilarni yozing" />);
    expect(screen.getByRole("textbox", { name: "Kuzatuv" })).toHaveAccessibleDescription("Belgilarni yozing");
    rerender(<Textarea id="clinical-note" label="Kuzatuv" hint="Belgilarni yozing" error="Izohni kiriting" />);
    const note = screen.getByRole("textbox", { name: "Kuzatuv" });
    expect(note).toHaveAttribute("id", "clinical-note");
    expect(note).toHaveAccessibleDescription("Izohni kiriting");
    expect(screen.queryByText("Belgilarni yozing")).not.toBeInTheDocument();
  });
});
