import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { AppShell } from "@/components/app-shell";

type PricingPayload = {
  currency: string;
  timezone: string;
  unit_label: string;
  unit_label_plural: string;
  prices: Record<string, number>;
  hours: Record<string, string>;
  persisted: boolean;
  note?: string;
};

const PRICE_ROWS: { key: string; label: string }[] = [
  { key: "colegio_dia", label: "Colegio 1 día" },
  { key: "colegio_plan_2", label: "Plan 2 d/sem · mes" },
  { key: "colegio_plan_3", label: "Plan 3 d/sem · mes" },
  { key: "colegio_plan_6", label: "Plan 6 d/sem · mes" },
  { key: "noche", label: "Solo noche" },
  { key: "pack", label: "Pack día + noche" },
  { key: "noche_mat", label: "Noche matriculado" },
  { key: "pack_mat", label: "Pack matriculado" },
];

function money(n: number | undefined): string {
  if (n == null) return "—";
  return n.toLocaleString("es-CO");
}

export function HotelTarifas() {
  const pricing = useQuery({
    queryKey: ["hotel-pricing"],
    queryFn: () => api<PricingPayload>("/hotel/pricing"),
  });

  const data = pricing.data;

  return (
    <AppShell title="Tarifas" subtitle="Hotel · precios y horarios">
      {pricing.isLoading ? (
        <p className="text-sm text-muted-foreground">Cargando tarifas…</p>
      ) : pricing.isError ? (
        <p className="text-sm text-destructive" role="alert">
          No se pudieron cargar las tarifas.
        </p>
      ) : (
        <div className="grid max-w-2xl gap-6">
          <section className="rounded-2xl border bg-card p-4 shadow-soft">
            <h2 className="mb-1 font-display text-lg font-semibold text-primary">Precios (COP)</h2>
            <p className="mb-3 text-xs text-muted-foreground">
              {data?.timezone}
              {data?.persisted ? "" : " · no persistido por sede"}
            </p>
            <ul className="divide-y divide-border">
              {PRICE_ROWS.map((row) => (
                <li
                  key={row.key}
                  className="flex items-center justify-between gap-3 py-2.5 text-sm"
                >
                  <span>{row.label}</span>
                  <strong className="tabular-nums">${money(data?.prices?.[row.key])}</strong>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-2xl border bg-card p-4 shadow-soft">
            <h2 className="mb-3 font-display text-lg font-semibold text-primary">Horarios</h2>
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">Hotel check-in</dt>
                <dd className="font-semibold tabular-nums">{data?.hours?.hotel_check_in}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Hotel check-out</dt>
                <dd className="font-semibold tabular-nums">{data?.hours?.hotel_check_out}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Colegio entrada</dt>
                <dd className="font-semibold tabular-nums">{data?.hours?.colegio_in}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Colegio salida</dt>
                <dd className="font-semibold tabular-nums">{data?.hours?.colegio_out}</dd>
              </div>
            </dl>
          </section>

          <p className="text-sm text-muted-foreground">
            Unidad: {data?.unit_label} / {data?.unit_label_plural}.
          </p>
        </div>
      )}
    </AppShell>
  );
}
