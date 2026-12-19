import { describe, expect, it } from "vitest";
import { normalizeChild } from "./children";

describe("child birth date form value", () => {
  it.each(["2021-04-12", "2021-04-12T00:00:00.000Z"])("keeps API date %s editable in the date input", (birthDate) => {
    expect(normalizeChild({ id: "child-1", birthDate }).dateOfBirth).toBe("2021-04-12");
  });
  it("does not roll an invalid API birth date into another month", () => {
    expect(normalizeChild({ id: "child-1", birthDate: "2026-02-31T00:00:00.000Z" }).dateOfBirth).toBe("");
  });
});
