import { describe, expect, it } from "vitest";
import { isValidCalendarDate, isValidChildName, normalizeUzbekPhone } from "./form-validation";

describe("form contracts", () => {
  it.each(["+998 90 123-45-67", "998901234567", "90 123 45 67", "0901234567"])("normalizes supported phone format %s", (phone) => {
    expect(normalizeUzbekPhone(phone)).toBe("+998901234567");
  });
  it.each(["letters901234567", "12345678", "++998901234567", "+9989012345678", ""])("rejects invalid phone %s", (phone) => {
    expect(normalizeUzbekPhone(phone)).toBeNull();
  });
  it("accepts real leap days and rejects impossible dates", () => {
    expect(isValidCalendarDate("2024-02-29")).toBe(true);
    expect(isValidCalendarDate("2025-02-29")).toBe(false);
    expect(isValidCalendarDate("2026-02-31")).toBe(false);
    expect(isValidCalendarDate("2026-13-01")).toBe(false);
  });
  it("checks the separate backend first and last name limits", () => {
    expect(isValidChildName("A")).toBe(true);
    expect(isValidChildName(`${"A".repeat(100)} ${"B".repeat(100)}`)).toBe(true);
    expect(isValidChildName("A".repeat(101))).toBe(false);
    expect(isValidChildName(`Ali ${"B".repeat(101)}`)).toBe(false);
    expect(isValidChildName("  ")).toBe(false);
  });
});
