import { describe, expect, it } from "vitest";
import { modulesQueryParam, viewMonthFinance } from "../report-modules";

const sample = {
  modules: {
    spa: { revenue: 100, cost: 20, subtotal: 80 },
    veterinary: { revenue: 50, cost: 0, subtotal: 50 },
    hotel: { revenue: 40, cost: 5, subtotal: 35 },
  },
  fixed_costs: { total: 30, included_in_operating: true },
  operating_result: 135,
};

describe("report-modules", () => {
  it("modulesQueryParam omits when all selected", () => {
    expect(modulesQueryParam(["spa", "veterinary", "hotel"], ["spa", "veterinary", "hotel"])).toBe(
      undefined,
    );
  });

  it("modulesQueryParam joins subset", () => {
    expect(modulesQueryParam(["spa", "hotel"], ["spa", "veterinary", "hotel"])).toBe("spa,hotel");
  });

  it("viewMonthFinance all modules includes fixed in RO", () => {
    const v = viewMonthFinance(sample, ["spa", "veterinary", "hotel"]);
    expect(v.revenue).toBe(190);
    expect(v.operatingResult).toBe(135);
    expect(v.fixedInRo).toBe(true);
  });

  it("viewMonthFinance spa+hotel excludes fixed", () => {
    const v = viewMonthFinance(sample, ["spa", "hotel"]);
    expect(v.selected).toEqual(["spa", "hotel"]);
    expect(v.revenue).toBe(140);
    expect(v.operatingResult).toBe(115);
    expect(v.fixedInRo).toBe(false);
  });
});
