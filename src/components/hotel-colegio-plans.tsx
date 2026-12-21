import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import {
  draftFromPlan,
  EMPTY_PLAN_DRAFT,
  formatCop,
  validatePlanDraft,
  type PlanDraft,
  type PlanDraftErrors,
  type PlanProduct,
} from "@/lib/hotel-plans";

const QUERY_KEY = "hotel-plan-products";

/** Tabla de planes mensuales de colegio (fuente: `hotel_plan_products`). Admin escribe; operador lee. */
export function HotelColegioPlans({ isAdmin }: { isAdmin: boolean }) {
  const qc = useQueryClient();
  const [editingId, setEditingId] = useState<string | "new" | null>(null);
  const [draft, setDraft] = useState<PlanDraft>(EMPTY_PLAN_DRAFT);
  const [errors, setErrors] = useState<PlanDraftErrors>({});
  const [status, setStatus] = useState("");

  const plans = useQuery({
    queryKey: [QUERY_KEY, isAdmin ? "all" : "active"],
    queryFn: () =>
      api<{ items: PlanProduct[] }>(
        `/hotel/plan-products?kind=colegio_mensual${isAdmin ? "&include_inactive=true" : ""}`,
      ),
  });
  const items = plans.data?.items ?? [];

  function refresh() {
    void qc.invalidateQueries({ queryKey: [QUERY_KEY] });
  }

  function closeEditor() {
    setEditingId(null);
    setErrors({});
  }

  const saveMut = useMutation({
    mutationFn: (vars: { id: string | "new"; body: Record<string, unknown> }) =>
      vars.id === "new"
        ? api<PlanProduct>("/hotel/plan-products", {
            method: "POST",
            body: { kind: "colegio_mensual", ...vars.body },
          })
        : api<PlanProduct>(`/hotel/plan-products/${encodeURIComponent(vars.id)}`, {
            method: "PATCH",
            body: vars.body,
          }),
    onSuccess: (p, vars) => {
      const msg = vars.id === "new" ? `Plan «${p.name}» creado` : `Plan «${p.name}» guardado`;
      toast.success(msg);
      setStatus(msg);
      closeEditor();
      refresh();
    },
    onError: (e: Error) => {
      toast.error(e.message || "No se pudo guardar el plan");
      setStatus(e.message || "No se pudo guardar el plan");
    },
  });

  const activeMut = useMutation({
    mutationFn: (vars: { plan: PlanProduct; active: boolean }) =>
      api<PlanProduct>(`/hotel/plan-products/${encodeURIComponent(vars.plan.id)}`, {
        method: "PATCH",
        body: { is_active: vars.active },
      }),
    onSuccess: (p, vars) => {
      refresh();
      if (vars.active) {
        const msg = `Plan «${p.name}» activado`;
        toast.success(msg);
        setStatus(msg);
        return;
      }
      const n = p.active_enrollments ?? 0;
      const msg =
        n > 0
          ? `Plan «${p.name}» desactivado. ${n} matrícula${n === 1 ? "" : "s"} vigente${n === 1 ? "" : "s"} se mantiene${n === 1 ? "" : "n"}.`
          : `Plan «${p.name}» desactivado.`;
      setStatus(msg);
      toast.success(msg, {
        action: {
          label: "Deshacer",
          onClick: () => activeMut.mutate({ plan: vars.plan, active: true }),
        },
      });
    },
    onError: (e: Error) => {
      toast.error(e.message || "No se pudo cambiar el estado");
      setStatus(e.message || "No se pudo cambiar el estado");
    },
  });

  function openNew() {
    setDraft(EMPTY_PLAN_DRAFT);
    setErrors({});
    setEditingId("new");
  }

  function openEdit(p: PlanProduct) {
    setDraft(draftFromPlan(p));
    setErrors({});
    setEditingId(p.id);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingId) return;
    const r = validatePlanDraft(draft);
    if (!r.ok) {
      setErrors(r.errors);
      return;
    }
    setErrors({});
    saveMut.mutate({ id: editingId, body: r.value });
  }

  const field = "mt-1 w-full rounded-md border bg-background px-2 py-1.5 text-sm";

  return (
    <section
      className="space-y-3 rounded-2xl border bg-card p-4 shadow-soft"
      aria-labelledby="colegio-plans-title"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="colegio-plans-title" className="text-sm font-semibold">
          Planes mensuales
        </h3>
        {isAdmin ? (
          <Button type="button" size="sm" onClick={openNew} disabled={editingId === "new"}>
            Agregar plan
          </Button>
        ) : null}
      </div>
      {!isAdmin ? (
        <p className="text-xs text-muted-foreground">Solo lectura: edita un administrador.</p>
      ) : null}

      {plans.isLoading ? (
        <p className="text-sm text-muted-foreground">Cargando planes…</p>
      ) : plans.isError ? (
        <p className="text-sm text-destructive" role="alert">
          No se pudieron cargar los planes.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Planes mensuales de colegio</caption>
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th scope="col" className="py-2 pr-2 font-medium">
                  Plan
                </th>
                <th scope="col" className="px-2 py-2 text-right font-medium">
                  Días/sem
                </th>
                <th scope="col" className="hidden px-2 py-2 text-right font-medium sm:table-cell">
                  Mín. días
                </th>
                <th scope="col" className="px-2 py-2 text-right font-medium">
                  Precio / mes
                </th>
                <th scope="col" className="px-2 py-2 font-medium">
                  Estado
                </th>
                {isAdmin ? (
                  <th scope="col" className="py-2 pl-2 text-right font-medium">
                    <span className="sr-only">Acciones</span>
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 6 : 5} className="py-3 text-muted-foreground">
                    No hay planes mensuales{isAdmin ? ". Agregá el primero." : "."}
                  </td>
                </tr>
              ) : (
                items.map((p) => (
                  <tr key={p.id} className="border-b last:border-0">
                    <th scope="row" className="py-2 pr-2 text-left font-medium">
                      <span className={p.is_active ? "" : "text-muted-foreground"}>{p.name}</span>
                    </th>
                    <td className="px-2 py-2 text-right tabular-nums">{p.days_per_week ?? "—"}</td>
                    <td className="hidden px-2 py-2 text-right tabular-nums sm:table-cell">
                      {p.min_days}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">${formatCop(p.price)}</td>
                    <td className="px-2 py-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs ${
                          p.is_active
                            ? "bg-primary/10 text-primary"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {p.is_active ? "Activo" : "Inactivo"}
                      </span>
                    </td>
                    {isAdmin ? (
                      <td className="whitespace-nowrap py-2 pl-2 text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="min-h-11 sm:min-h-0"
                          aria-label={`Editar plan ${p.name}`}
                          onClick={() => openEdit(p)}
                        >
                          Editar
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="min-h-11 sm:min-h-0"
                          aria-label={`${p.is_active ? "Desactivar" : "Activar"} plan ${p.name}`}
                          disabled={activeMut.isPending}
                          onClick={() => activeMut.mutate({ plan: p, active: !p.is_active })}
                        >
                          {p.is_active ? "Desactivar" : "Activar"}
                        </Button>
                      </td>
                    ) : null}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {isAdmin && editingId ? (
        <form
          onSubmit={submit}
          noValidate
          className="grid gap-3 rounded-xl border bg-muted/30 p-3"
          aria-label={editingId === "new" ? "Nuevo plan" : "Editar plan"}
        >
          <h4 className="text-sm font-semibold">
            {editingId === "new" ? "Nuevo plan" : "Editar plan"}
          </h4>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm" htmlFor="plan-name">
              Nombre
              <input
                id="plan-name"
                className={field}
                value={draft.name}
                maxLength={120}
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? "plan-name-err" : undefined}
                onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
              />
              {errors.name ? (
                <span id="plan-name-err" role="alert" className="text-xs text-destructive">
                  {errors.name}
                </span>
              ) : null}
            </label>
            <label className="block text-sm" htmlFor="plan-price">
              Precio / mes (COP)
              <input
                id="plan-price"
                type="number"
                inputMode="numeric"
                min={0}
                step={1000}
                className={`${field} tabular-nums`}
                value={draft.price}
                aria-invalid={Boolean(errors.price)}
                aria-describedby={errors.price ? "plan-price-err" : undefined}
                onChange={(e) => setDraft((d) => ({ ...d, price: e.target.value }))}
              />
              {errors.price ? (
                <span id="plan-price-err" role="alert" className="text-xs text-destructive">
                  {errors.price}
                </span>
              ) : null}
            </label>
            <label className="block text-sm" htmlFor="plan-days">
              Días por semana
              <select
                id="plan-days"
                className={field}
                value={draft.days_per_week}
                onChange={(e) => setDraft((d) => ({ ...d, days_per_week: e.target.value }))}
              >
                {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                  <option key={n} value={String(n)}>
                    {n}
                  </option>
                ))}
              </select>
              {errors.days_per_week ? (
                <span role="alert" className="text-xs text-destructive">
                  {errors.days_per_week}
                </span>
              ) : null}
            </label>
            <label className="block text-sm" htmlFor="plan-min">
              Mínimo de días
              <input
                id="plan-min"
                type="number"
                inputMode="numeric"
                min={1}
                className={`${field} tabular-nums`}
                value={draft.min_days}
                aria-invalid={Boolean(errors.min_days)}
                aria-describedby={errors.min_days ? "plan-min-err" : "plan-min-help"}
                onChange={(e) => setDraft((d) => ({ ...d, min_days: e.target.value }))}
              />
              {errors.min_days ? (
                <span id="plan-min-err" role="alert" className="text-xs text-destructive">
                  {errors.min_days}
                </span>
              ) : (
                <span id="plan-min-help" className="text-xs text-muted-foreground">
                  Aplica a matrículas nuevas.
                </span>
              )}
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" disabled={saveMut.isPending}>
              {saveMut.isPending ? "Guardando…" : "Guardar plan"}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={closeEditor}>
              Cancelar
            </Button>
          </div>
        </form>
      ) : null}

      <p className="sr-only" role="status" aria-live="polite">
        {status}
      </p>
    </section>
  );
}
