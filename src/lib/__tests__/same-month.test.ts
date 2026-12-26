import { describe, expect, it } from "vitest";
import { isSameMonth } from "../format";

describe("isSameMonth", () => {
  const today = new Date(2026, 11, 26);

  it("accepts any day of the same month and year", () => {
    expect(isSameMonth(new Date(2026, 11, 1), today)).toBe(true);
    expect(isSameMonth(new Date(2026, 11, 31, 23, 59), today)).toBe(true);
  });

  it("rejects the same month of another year", () => {
    expect(isSameMonth(new Date(2025, 11, 26), today)).toBe(false);
  });

  it("rejects the neighbouring months", () => {
    expect(isSameMonth(new Date(2026, 10, 30), today)).toBe(false);
    expect(isSameMonth(new Date(2027, 0, 1), today)).toBe(false);
  });
});
