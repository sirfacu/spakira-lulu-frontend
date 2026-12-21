/** Planes mensuales de colegio (`/hotel/plan-products`, kind=colegio_mensual). */

export type PlanProduct = {
  id: string;
  kind: "colegio_mensual" | "hotel_estadia_larga";
  name: string;
  price: number;
  min_days: number;
  night_credits: number | null;
  days_per_week: number | null;
  is_active: boolean;
  /** Solo en la respuesta de PATCH. */
  active_enrollments?: number;
};

export type PlanDraft = {
  name: string;
  price: string;
  days_per_week: string;
  min_days: string;
};

export type PlanDraftErrors = Partial<Record<keyof PlanDraft, string>>;

export type PlanPayload = {
  name: string;
  price: number;
  days_per_week: number;
  min_days: number;
};

export const EMPTY_PLAN_DRAFT: PlanDraft = {
  name: "",
  price: "",
  days_per_week: "3",
  min_days: "1",
};

export function draftFromPlan(p: PlanProduct): PlanDraft {
  return {
    name: p.name,
    price: String(Math.round(p.price)),
    days_per_week: String(p.days_per_week ?? 3),
    min_days: String(p.min_days),
  };
}

/** Valida el borrador del editor. Devuelve errores por campo o el payload listo. */
export function validatePlanDraft(
  d: PlanDraft,
): { ok: true; value: PlanPayload } | { ok: false; errors: PlanDraftErrors } {
  const errors: PlanDraftErrors = {};
  const name = d.name.trim();
  if (!name) errors.name = "Poné un nombre para el plan.";
  else if (name.length > 120) errors.name = "Máximo 120 caracteres.";

  const price = d.price.trim() === "" ? NaN : Number(d.price);
  if (!Number.isFinite(price) || price < 0) errors.price = "Precio inválido (0 o más).";

  const dpw = Number(d.days_per_week);
  if (!Number.isInteger(dpw) || dpw < 1 || dpw > 7) {
    errors.days_per_week = "Elegí de 1 a 7 días por semana.";
  }

  const minDays = Number(d.min_days);
  if (!Number.isInteger(minDays) || minDays < 1 || minDays > 366) {
    errors.min_days = "Entre 1 y 366 días.";
  }

  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { name, price, days_per_week: dpw, min_days: minDays } };
}

export function formatCop(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return n.toLocaleString("es-CO");
}

/** Texto del selector de plan en la reserva: "Plan 3 d/sem · mes — $500.000". */
export function planOptionLabel(p: Pick<PlanProduct, "name" | "price">): string {
  return `${p.name} — $${formatCop(p.price)}`;
}

/** Cobro plano del período a partir del precio mensual (espejo de `period_charge` en BE). */
export function periodChargePreview(
  unit: "week" | "fortnight" | "month",
  monthlyPrice: number,
): number {
  const div = unit === "month" ? 1 : unit === "fortnight" ? 2 : 4;
  return Math.round((monthlyPrice / div) * 100) / 100;
}
