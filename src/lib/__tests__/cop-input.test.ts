import { describe, expect, it } from "vitest";
import { formatCopInput, parseCopInput } from "@/lib/cop-input";

describe("parseCopInput", () => {
  it.each([
    ["80.000", 80000],
    ["1.250.000", 1250000],
    ["80000", 80000],
    ["$ 80.000", 80000],
    ["80.000,50", 80000.5],
    ["0", 0],
  ])("lee %s", (raw, expected) => {
    expect(parseCopInput(raw)).toBe(expected);
  });

  it.each(["", "  ", "abc", "-5", "80.5", "1.00", "80,000", "8.0000", "1,2,3"])(
    "rechaza «%s»",
    (raw) => {
      expect(parseCopInput(raw)).toBeNull();
    },
  );

  it("lee lo que muestra el campo", () => {
    for (const value of [0, 950, 80000, 1250000.5]) {
      expect(parseCopInput(formatCopInput(value))).toBe(value);
    }
  });
});
