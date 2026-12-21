import { describe, expect, it } from "vitest";
import {
  draftFromPlan,
  EMPTY_PLAN_DRAFT,
  formatCop,
  periodChargePreview,
  planOptionLabel,
  validatePlanDraft,
  type PlanProduct,
} from "../hotel-plans";

const plan: PlanProduct = {
  id: "p1",
  kind: "colegio_mensual",
  name: "Plan 3 d/sem · mes",
  price: 500000,
  min_days: 1,
  night_credits: null,
  days_per_week: 3,
  is_active: true,
};

describe("validatePlanDraft", () => {
  it("sí: acepta un borrador válido y recorta el nombre", () => {
    const r = validatePlanDraft({
      name: "  Plan 4 d/sem  ",
      price: "450000",
      days_per_week: "4",
      min_days: "20",
    });
    expect(r).toEqual({
      ok: true,
      value: { name: "Plan 4 d/sem", price: 450000, days_per_week: 4, min_days: 20 },
    });
  });

  it("no: nombre vacío, precio vacío/negativo/NaN, días fuera de rango", () => {
    const r = validatePlanDraft({ name: " ", price: "", days_per_week: "8", min_days: "0" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(Object.keys(r.errors).sort()).toEqual(["days_per_week", "min_days", "name", "price"]);
    }
    const neg = validatePlanDraft({ ...EMPTY_PLAN_DRAFT, name: "x", price: "-1" });
    expect(neg.ok).toBe(false);
    const nan = validatePlanDraft({ ...EMPTY_PLAN_DRAFT, name: "x", price: "abc" });
    expect(nan.ok).toBe(false);
  });

  it("fallo: decimales en días y precio infinito se rechazan", () => {
    expect(
      validatePlanDraft({ ...EMPTY_PLAN_DRAFT, name: "x", price: "1", days_per_week: "2.5" }).ok,
    ).toBe(false);
    expect(validatePlanDraft({ ...EMPTY_PLAN_DRAFT, name: "x", price: "Infinity" }).ok).toBe(false);
    expect(validatePlanDraft({ ...EMPTY_PLAN_DRAFT, name: "x".repeat(121), price: "1" }).ok).toBe(
      false,
    );
  });
});

describe("helpers de planes", () => {
  it("draftFromPlan / planOptionLabel / formatCop", () => {
    expect(draftFromPlan(plan)).toEqual({
      name: "Plan 3 d/sem · mes",
      price: "500000",
      days_per_week: "3",
      min_days: "1",
    });
    expect(formatCop(null)).toBe("—");
    expect(planOptionLabel(plan)).toContain("Plan 3 d/sem");
  });

  it("periodChargePreview coincide con el BE (plano por período)", () => {
    expect(periodChargePreview("month", 500000)).toBe(500000);
    expect(periodChargePreview("fortnight", 500000)).toBe(250000);
    expect(periodChargePreview("week", 400000)).toBe(100000);
  });
});
