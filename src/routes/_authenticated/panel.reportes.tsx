import { pageTitle } from "@/lib/page-title";
import { useEffect, useMemo, useState } from "react";
import { createFileRoute, useRouteContext } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import { toast } from "sonner";
import { AppShell } from "@/components/app-shell";
import { SectionCard, StatCard } from "@/components/ui-kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  petsQuery,
  serviceMarginsQuery,
  monthFinanceQuery,
  monthClosesQuery,
  monthCloseStatusQuery,
  closeFinanceMonth,
  downloadMonthFinancePdf,
  fixedCostsQuery,
  createFixedCostEntry,
  updateFixedCostEntry,
  deleteFixedCostEntry,
  appointmentCostDetailQuery,
  staffQuery,
  getLocations,
  type FixedCostEntry,
  type ServiceMarginLine,
} from "@/lib/spa-queries";
import { WorkingLocationBar } from "@/components/working-location-bar";
import { cop, dayKey, shortDate } from "@/lib/format";
import {
  REPORT_MODULE_LABEL,
  REPORT_MODULE_ORDER,
  modulesQueryParam,
  viewMonthFinance,
} from "@/lib/report-modules";
import { cn } from "@/lib/utils";
import {
  DollarSign,
  Dog,
  CalendarCheck,
  TrendingUp,
  Wallet,
  PiggyBank,
  Trash2,
  Plus,
  Scissors,
  Package,
} from "lucide-react";
import { requirePathAccess } from "@/lib/route-access";
import { permissionsFor } from "@/lib/roles";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/panel/reportes")({
  beforeLoad: requirePathAccess("/panel/reportes"),
  head: () => ({
    meta: [
      { title: pageTitle("Reportes") },
      {
        name: "description",
        content:
          "Margen por servicios cerrados, gastos fijos del mes y resultado operativo de Spa Kira.",
      },
      { property: "og:title", content: pageTitle("Reportes") },
      {
        property: "og:description",
        content: "Finanzas: margen de contribución y costos fijos.",
      },
    ],
  }),
  component: Reportes,
});

const COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

function currentYearMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function monthStartEnd(ym: string): { from: string; to: string } {
  const [ys, ms] = ym.split("-");
  const y = Number(ys);
  const m = Number(ms);
  const last = new Date(y, m, 0).getDate();
  return {
    from: `${ym}-01`,
    to: `${ym}-${String(last).padStart(2, "0")}`,
  };
}

const ALL_REPORTS = "todas";

function Reportes() {
  const { user } = useRouteContext({ from: "/_authenticated" });
  const canFinance = permissionsFor(user?.role).canViewSalesAnalytics;
  const [tab, setTab] = useState("resumen");
  const [yearMonth, setYearMonth] = useState(currentYearMonth);
  const [reportLocationId, setReportLocationId] = useState(ALL_REPORTS);
  const [reportMods, setReportMods] = useState<string[]>([]);
  const locationsQ = useQuery({ queryKey: ["locations"], queryFn: getLocations });
  const activeLocations = (locationsQ.data?.items ?? []).filter((x) => x.active);
  const scopedLocationId = reportLocationId === ALL_REPORTS ? null : reportLocationId;
  const selectedLocation =
    activeLocations.find((x) => x.id === reportLocationId) ?? activeLocations[0] ?? null;
  const monthMetaQ = useQuery({
    ...monthFinanceQuery(yearMonth, scopedLocationId),
    enabled: canFinance,
  });
  const enabledMods = REPORT_MODULE_ORDER.filter((k) => monthMetaQ.data?.modules?.[k]);
  useEffect(() => {
    if (!enabledMods.length) return;
    setReportMods((prev) => {
      if (!prev.length) return [...enabledMods];
      const kept = prev.filter((k) => enabledMods.includes(k));
      return kept.length ? kept : [...enabledMods];
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sync when module set changes
  }, [enabledMods.join("|")]);
  const selectedReportMods = reportMods.length ? reportMods : enabledMods;
  const modulesCsv = modulesQueryParam(selectedReportMods, enabledMods);
  const modScopeLabel = !modulesCsv
    ? "Todos los módulos"
    : selectedReportMods
        .map((k) => REPORT_MODULE_LABEL[k as keyof typeof REPORT_MODULE_LABEL] || k)
        .join(" + ");

  const range = useMemo(() => monthStartEnd(yearMonth), [yearMonth]);

  const toggleReportMod = (key: string) => {
    setReportMods((prev) => {
      const base = prev.length ? prev : enabledMods;
      if (base.includes(key)) {
        const next = base.filter((x) => x !== key);
        return next.length ? next : base;
      }
      return [...base, key];
    });
  };

  return (
    <AppShell title="Reportes" subtitle="Ingresos, costos y resultado del mes">
      {activeLocations.length ? (
        <WorkingLocationBar
          noun="Reportes"
          location={selectedLocation}
          locations={activeLocations}
          selectedId={reportLocationId}
          allOption={{ id: ALL_REPORTS, label: "Todas las sedes" }}
          onChange={setReportLocationId}
        />
      ) : null}
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label htmlFor="reportes-mes" className="text-xs">
            Mes
          </Label>
          <Input
            id="reportes-mes"
            type="month"
            className="h-10 w-44 rounded-xl"
            value={yearMonth}
            onChange={(e) => setYearMonth(e.target.value || currentYearMonth())}
          />
        </div>
        <p className="pb-2 text-xs text-muted-foreground" aria-live="polite">
          Alcance:{" "}
          {reportLocationId === ALL_REPORTS ? "Todas las sedes" : selectedLocation?.name || "Sede"}
          {" · "}
          {modScopeLabel}
          {" · "}
          {yearMonth}
        </p>
      </div>
      {canFinance && enabledMods.length > 0 ? (
        <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filtrar por módulo">
          <button
            type="button"
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-semibold",
              !modulesCsv
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground",
            )}
            aria-pressed={!modulesCsv}
            onClick={() => setReportMods([...enabledMods])}
          >
            Todos
          </button>
          {enabledMods.map((k) => (
            <button
              key={k}
              type="button"
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-semibold",
                selectedReportMods.includes(k)
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border bg-card text-muted-foreground",
              )}
              aria-pressed={selectedReportMods.includes(k)}
              onClick={() => toggleReportMod(k)}
            >
              {REPORT_MODULE_LABEL[k]}
            </button>
          ))}
        </div>
      ) : null}

      <Tabs value={tab} onValueChange={setTab} className="space-y-4">
        <TabsList className="flex h-auto flex-wrap gap-1" aria-label="Secciones de reportes">
          <TabsTrigger value="resumen">Resumen</TabsTrigger>
          <TabsTrigger value="margen" disabled={!canFinance}>
            Margen servicios
          </TabsTrigger>
          <TabsTrigger value="fijos" disabled={!canFinance}>
            Gastos
          </TabsTrigger>
          <TabsTrigger value="mes" disabled={!canFinance}>
            Resultado del mes
          </TabsTrigger>
          <TabsTrigger value="cierre" disabled={!canFinance}>
            Cierre
          </TabsTrigger>
        </TabsList>

        <TabsContent value="resumen" className="space-y-6">
          <ResumenTab
            canFinance={canFinance}
            yearMonth={yearMonth}
            locationId={scopedLocationId}
            locationLabel={
              reportLocationId === ALL_REPORTS
                ? "Todas las sedes"
                : selectedLocation?.name || "Sede"
            }
            selectedMods={selectedReportMods}
            modulesCsv={modulesCsv}
          />
        </TabsContent>
        <TabsContent value="margen" className="space-y-6">
          {canFinance ? (
            <MargenTab dateFrom={range.from} dateTo={range.to} locationId={scopedLocationId} />
          ) : null}
        </TabsContent>
        <TabsContent value="fijos" className="space-y-6">
          {canFinance ? (
            <FijosTab
              yearMonth={yearMonth}
              locationId={scopedLocationId}
              locations={activeLocations.map((x) => ({ id: x.id, name: x.name }))}
            />
          ) : null}
        </TabsContent>
        <TabsContent value="mes" className="space-y-6">
          {canFinance ? (
            <MesTab
              yearMonth={yearMonth}
              locationId={scopedLocationId}
              selectedMods={selectedReportMods}
              modulesCsv={modulesCsv}
            />
          ) : null}
        </TabsContent>
        <TabsContent value="cierre" className="space-y-6">
          {canFinance ? (
            <CierreTab
              yearMonth={yearMonth}
              locationId={scopedLocationId}
              modulesCsv={modulesCsv}
            />
          ) : null}
        </TabsContent>
      </Tabs>
    </AppShell>
  );
}

function ResumenTab({
  canFinance,
  yearMonth,
  locationId,
  locationLabel,
  selectedMods,
  modulesCsv,
}: {
  canFinance: boolean;
  yearMonth: string;
  locationId: string | null;
  locationLabel: string;
  selectedMods: string[];
  modulesCsv?: string;
}) {
  const range = useMemo(() => monthStartEnd(yearMonth), [yearMonth]);
  const monthQ = useQuery({
    ...monthFinanceQuery(yearMonth, locationId),
    enabled: canFinance,
  });
  const marginsQ = useQuery({
    ...serviceMarginsQuery(range.from, range.to, locationId),
    enabled: canFinance && selectedMods.includes("spa"),
  });
  const pets = useQuery(petsQuery);

  const view = useMemo(
    () => viewMonthFinance(monthQ.data, selectedMods),
    [monthQ.data, selectedMods],
  );
  const modules = view.modules;
  const apptCount = Number(marginsQ.data?.summary?.appointments ?? 0);
  const showSpaAppts = selectedMods.includes("spa");

  const trend = useMemo(() => {
    const byIso = new Map<string, number>();
    const add = (isoDay: string, amount: number) => {
      if (!amount) return;
      byIso.set(isoDay, (byIso.get(isoDay) ?? 0) + amount);
    };
    if (view.selected.includes("spa")) {
      for (const line of marginsQ.data?.lines ?? []) {
        const iso = line.starts_at || line.closed_at;
        if (!iso) continue;
        add(dayKey(new Date(iso)), Number(line.revenue || 0));
      }
    }
    if (view.selected.includes("hotel")) {
      for (const row of monthQ.data?.series?.hotel_by_day ?? []) {
        add(String(row.day), Number(row.total || 0));
      }
    }
    if (view.selected.includes("veterinary")) {
      for (const row of monthQ.data?.series?.veterinary_by_day ?? []) {
        add(String(row.day), Number(row.total || 0));
      }
    }
    const days: { day: string; total: number }[] = [];
    const cursor = new Date(`${range.from}T12:00:00`);
    const end = new Date(`${range.to}T12:00:00`);
    while (cursor <= end) {
      const key = dayKey(cursor);
      days.push({
        day: shortDate(cursor.toISOString()),
        total: byIso.get(key) ?? 0,
      });
      cursor.setDate(cursor.getDate() + 1);
    }
    return days;
  }, [view.selected, marginsQ.data?.lines, monthQ.data?.series, range.from, range.to]);

  const pie = useMemo(() => {
    if (view.selected.length === 1 && view.selected[0] === "spa") {
      return (marginsQ.data?.by_service ?? [])
        .map((s) => ({ name: s.service_name, value: Number(s.revenue || 0) }))
        .filter((s) => s.value > 0)
        .slice(0, 5);
    }
    return view.selected
      .map((k) => ({
        name: REPORT_MODULE_LABEL[k as keyof typeof REPORT_MODULE_LABEL] || k,
        value: Number(modules[k]?.revenue || 0),
      }))
      .filter((s) => s.value > 0);
  }, [view.selected, marginsQ.data?.by_service, modules]);

  return (
    <>
      <p className="text-xs text-muted-foreground">
        {locationLabel}
        {modulesCsv
          ? ` · ${view.selected.map((k) => REPORT_MODULE_LABEL[k as keyof typeof REPORT_MODULE_LABEL] || k).join(" + ")}`
          : " · todos los módulos"}
        {" · "}
        pendientes / por validar no entran
        {!view.fixedInRo ? " · fijos fuera del RO (vista filtrada)" : ""}
      </p>
      <p className="sr-only" aria-live="polite">
        {canFinance
          ? monthQ.isLoading
            ? "Cargando resultado operativo"
            : monthQ.isError
              ? "Error al cargar finanzas del mes"
              : `Resultado operativo ${cop(view.operatingResult)} · ${locationLabel} · ${yearMonth}`
          : "Sin permiso de finanzas"}
      </p>
      {monthQ.isError ? (
        <p className="text-sm text-destructive" role="alert">
          {(monthQ.error as Error)?.message || "No se pudo cargar el mes"}
        </p>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={DollarSign}
          label={view.vat > 0 ? `Ingresos sin IVA ${yearMonth}` : `Ingresos ${yearMonth}`}
          value={canFinance ? (monthQ.isLoading ? "…" : cop(view.revenue)) : "—"}
          {...(canFinance && view.vat > 0
            ? { hint: `IVA cobrado (no es ingreso) ${cop(view.vat)}` }
            : {})}
          tone="accent"
        />
        <StatCard
          icon={PiggyBank}
          label="Resultado operativo"
          value={canFinance ? (monthQ.isLoading ? "…" : cop(view.operatingResult)) : "—"}
          tone="mint"
        />
        <StatCard
          icon={CalendarCheck}
          label={`Citas cobradas ${yearMonth}`}
          value={canFinance ? (!showSpaAppts ? "—" : marginsQ.isLoading ? "…" : apptCount) : "—"}
          tone="primary"
        />
        <StatCard
          icon={Dog}
          label="Mascotas (total)"
          value={(pets.data ?? []).length}
          tone="gold"
        />
      </div>
      {canFinance && view.selected.length > 0 ? (
        <div
          className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
          aria-label="Subtotales por módulo"
        >
          {view.selected.map((k) => {
            const block = modules[k];
            if (!block) return null;
            return (
              <SectionCard
                key={k}
                title={REPORT_MODULE_LABEL[k as keyof typeof REPORT_MODULE_LABEL] || k}
              >
                <p className="text-2xl font-semibold tabular-nums text-primary" aria-live="polite">
                  {cop(block.subtotal)}
                </p>
                <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                  <li className="flex justify-between gap-2">
                    <span>{Number(block.vat || 0) > 0 ? "Ingresos sin IVA" : "Ingresos"}</span>
                    <span className="tabular-nums text-foreground">{cop(block.revenue)}</span>
                  </li>
                  {Number(block.vat || 0) > 0 ? (
                    <li className="flex justify-between gap-2">
                      <span>IVA cobrado (no es ingreso)</span>
                      <span className="tabular-nums text-foreground">{cop(block.vat)}</span>
                    </li>
                  ) : null}
                  <li className="flex justify-between gap-2">
                    <span>Costos / fees</span>
                    <span className="tabular-nums text-foreground">{cop(block.cost)}</span>
                  </li>
                </ul>
                {block.note ? (
                  <p className="mt-2 text-[11px] text-muted-foreground">{block.note}</p>
                ) : null}
              </SectionCard>
            );
          })}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <SectionCard title={`Ingresos por día (${yearMonth})`}>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trend}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis dataKey="day" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => cop(Number(v))} />
                <Line type="monotone" dataKey="total" stroke="var(--primary)" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <ul className="mt-2 max-h-28 space-y-1 overflow-y-auto text-xs text-muted-foreground">
            {trend
              .filter((d) => d.total > 0)
              .map((d) => (
                <li key={d.day} className="flex justify-between gap-2">
                  <span>{d.day}</span>
                  <span className="tabular-nums text-foreground">{cop(d.total)}</span>
                </li>
              ))}
          </ul>
        </SectionCard>
        <SectionCard
          title={
            view.selected.length === 1 && view.selected[0] === "spa"
              ? `Por servicio spa (${yearMonth})`
              : `Por módulo (${yearMonth})`
          }
        >
          <div className="h-64">
            {pie.length === 0 ? (
              <p className="flex h-full items-center justify-center text-sm text-muted-foreground">
                Sin ingresos en la selección.
              </p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={pie} dataKey="value" nameKey="name" outerRadius={80} label>
                    {pie.map((_, i) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v) => cop(Number(v))} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
          {pie.length > 0 ? (
            <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
              {pie.map((s) => (
                <li key={s.name} className="flex justify-between gap-2">
                  <span className="truncate">{s.name}</span>
                  <span className="tabular-nums text-foreground">{cop(s.value)}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </SectionCard>
      </div>
    </>
  );
}

function MargenTab({
  dateFrom,
  dateTo,
  locationId,
}: {
  dateFrom: string;
  dateTo: string;
  locationId: string | null;
}) {
  const q = useQuery(serviceMarginsQuery(dateFrom, dateTo, locationId));
  const s = q.data?.summary;
  const [selected, setSelected] = useState<ServiceMarginLine | null>(null);

  return (
    <>
      <p className="text-xs text-muted-foreground">
        Citas cerradas · cobrado − insumos − comisión. Tocá una fila para el desglose.
      </p>
      {q.isLoading ? <p className="text-sm text-muted-foreground">Cargando…</p> : null}
      {q.isError ? (
        <p className="text-sm text-destructive">
          {(q.error as Error)?.message || "No se pudo cargar el margen"}
        </p>
      ) : null}
      {s ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            icon={DollarSign}
            label="Cobrado servicios"
            value={cop(s.revenue)}
            tone="accent"
          />
          <StatCard icon={Wallet} label="Insumos" value={cop(s.materials_cost)} tone="gold" />
          <StatCard
            icon={Scissors}
            label="Costo groomer"
            value={cop(s.labor_cost)}
            tone="primary"
          />
          <StatCard
            icon={TrendingUp}
            label="Margen contribución"
            value={cop(s.contribution_margin)}
            tone="mint"
          />
        </div>
      ) : null}
      {s && s.missing_materials_snapshot > 0 ? (
        <p className="text-xs text-amber-700 dark:text-amber-400">
          {s.missing_materials_snapshot} cita(s) sin snapshot de insumos (costo de productos en $0).
        </p>
      ) : null}
      {s && s.labor_cost === 0 && s.appointments > 0 ? (
        <p className="text-xs text-amber-700 dark:text-amber-400">
          Costo groomer en $0: en Personal el staff debe tener pago <strong>porcentaje</strong> o{" "}
          <strong>mixto</strong> con % de comisión. Si es sueldo fijo, cargalo en Gastos fijos como
          nómina.
        </p>
      ) : null}

      <SectionCard title="Por tipo de servicio">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[32rem] text-left text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th className="py-2 pr-3 font-medium">Servicio</th>
                <th className="py-2 pr-3 font-medium">Citas</th>
                <th className="py-2 pr-3 font-medium">Cobrado</th>
                <th className="py-2 pr-3 font-medium">Insumos</th>
                <th className="py-2 pr-3 font-medium">Groomer</th>
                <th className="py-2 font-medium">Margen</th>
              </tr>
            </thead>
            <tbody>
              {(q.data?.by_service ?? []).map((row) => (
                <tr key={row.service_id ?? row.service_name} className="border-t border-border/60">
                  <td className="py-2 pr-3">{row.service_name}</td>
                  <td className="py-2 pr-3 tabular-nums">{row.count}</td>
                  <td className="py-2 pr-3 tabular-nums">{cop(row.revenue)}</td>
                  <td className="py-2 pr-3 tabular-nums">{cop(row.materials_cost)}</td>
                  <td className="py-2 pr-3 tabular-nums">{cop(row.labor_cost)}</td>
                  <td className="py-2 tabular-nums font-medium">{cop(row.contribution_margin)}</td>
                </tr>
              ))}
              {!q.data?.by_service?.length ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-muted-foreground">
                    Sin citas cobradas en este mes.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard title="Detalle por cita">
        <p className="mb-2 text-xs text-muted-foreground">Clic en una fila para ver el desglose.</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th className="py-2 pr-3 font-medium">Cierre</th>
                <th className="py-2 pr-3 font-medium">Servicio</th>
                <th className="py-2 pr-3 font-medium">Mascota</th>
                <th className="py-2 pr-3 font-medium">Groomer</th>
                <th className="py-2 pr-3 font-medium">Cobrado</th>
                <th className="py-2 pr-3 font-medium">Insumos</th>
                <th className="py-2 pr-3 font-medium">Costo groomer</th>
                <th className="py-2 pr-3 font-medium">Adicionales</th>
                <th className="py-2 pr-3 font-medium">Margen adic.</th>
                <th className="py-2 font-medium">Margen</th>
              </tr>
            </thead>
            <tbody>
              {(q.data?.lines ?? []).map((line) => (
                <tr
                  key={line.appointment_id}
                  className={cn(
                    "cursor-pointer border-t border-border/60 transition-colors hover:bg-muted/50",
                    selected?.appointment_id === line.appointment_id && "bg-muted/40",
                  )}
                  onClick={() => setSelected(line)}
                >
                  <td className="py-2 pr-3 whitespace-nowrap text-xs text-muted-foreground">
                    {line.starts_at ? shortDate(line.starts_at) : "—"}
                    {line.closed_at ? (
                      <span className="block text-[10px]">cierre {shortDate(line.closed_at)}</span>
                    ) : null}
                  </td>
                  <td className="py-2 pr-3">{line.service_name}</td>
                  <td className="py-2 pr-3">{line.pet_name ?? "—"}</td>
                  <td className="py-2 pr-3">{line.staff_name ?? "—"}</td>
                  <td className="py-2 pr-3 tabular-nums">{cop(line.revenue)}</td>
                  <td className="py-2 pr-3 tabular-nums">
                    {line.has_materials_snapshot ? cop(line.materials_cost) : "—"}
                  </td>
                  <td className="py-2 pr-3 tabular-nums">{cop(line.labor_cost)}</td>
                  <td className="py-2 pr-3 tabular-nums">
                    {line.extras_revenue ? cop(line.extras_revenue) : "—"}
                  </td>
                  <td className="py-2 pr-3 tabular-nums">
                    {line.extras_revenue ? cop(line.extras_margin ?? 0) : "—"}
                  </td>
                  <td className="py-2 tabular-nums font-medium">
                    {cop(line.contribution_margin)}
                    {line.margin_pct != null ? (
                      <span className="ml-1 text-xs text-muted-foreground">
                        ({line.margin_pct}%)
                      </span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <AppointmentCostDialog
        line={selected}
        open={!!selected}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      />
    </>
  );
}

function AppointmentCostDialog({
  line,
  open,
  onOpenChange,
}: {
  line: ServiceMarginLine | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const detail = useQuery({
    ...appointmentCostDetailQuery(line?.appointment_id ?? null),
    retry: 1,
  });
  const d = detail.data;
  const waiting = detail.isPending || (detail.isFetching && !d && !detail.isError);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle>Desglose de la cita</DialogTitle>
        </DialogHeader>
        {!line ? null : waiting ? (
          <p className="text-sm text-muted-foreground">Cargando…</p>
        ) : detail.isError ? (
          <p className="text-sm text-destructive">
            {(detail.error as Error)?.message || "No se pudo cargar el desglose"}
          </p>
        ) : d ? (
          <div className="space-y-4 text-sm">
            <div className="space-y-1 text-muted-foreground">
              <p>
                <span className="font-medium text-foreground">{d.service_name}</span>
                {d.pet_name ? ` · ${d.pet_name}` : ""}
              </p>
              <p>
                Groomer: {d.staff_name ?? "—"}
                {d.starts_at ? ` · agenda ${shortDate(d.starts_at)}` : ""}
                {d.closed_at ? ` · cierre ${shortDate(d.closed_at)}` : ""}
                {d.staff_commission_pct != null ? ` · ${d.staff_commission_pct}%` : ""}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-border/70 px-3 py-2">
                <p className="text-xs text-muted-foreground">Cobrado</p>
                <p className="tabular-nums font-medium">{cop(d.revenue)}</p>
              </div>
              <div className="rounded-xl border border-border/70 px-3 py-2">
                <p className="text-xs text-muted-foreground">Margen</p>
                <p className="tabular-nums font-medium">{cop(d.contribution_margin)}</p>
              </div>
            </div>

            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Insumos
              </h4>
              {d.materials.length ? (
                <ul className="divide-y divide-border/60 rounded-xl border border-border/70">
                  {d.materials.map((m, idx) => (
                    <li
                      key={`${m.material_role}-${m.inventory_item_id ?? idx}`}
                      className="flex items-start justify-between gap-3 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="font-medium leading-snug">{m.label}</p>
                        <p className="text-xs text-muted-foreground">
                          {m.quantity} {m.quantity_unit} · {cop(m.unit_cost)}/{m.quantity_unit}
                        </p>
                      </div>
                      <p className="shrink-0 tabular-nums">{cop(m.line_cost)}</p>
                    </li>
                  ))}
                  <li className="flex justify-between px-3 py-2 text-xs font-medium">
                    <span>Total insumos</span>
                    <span className="tabular-nums">{cop(d.materials_cost)}</span>
                  </li>
                </ul>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Sin snapshot de insumos en esta cita.
                </p>
              )}
            </div>

            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Costo groomer
              </h4>
              <div className="rounded-xl border border-border/70 px-3 py-2">
                <div className="flex justify-between gap-3">
                  <span>Comisión · {d.groomer.staff_name ?? "sin asignar"}</span>
                  <span className="tabular-nums font-medium">{cop(d.groomer.labor_cost)}</span>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">{d.groomer.note}</p>
              </div>
            </div>

            {(d.extras ?? []).length ? (
              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Adicionales (mostrador)
                </h4>
                <ul className="divide-y divide-border/60 rounded-xl border border-border/70">
                  {d.extras!.map((ex, idx) => (
                    <li key={`${ex.label}-${idx}`} className="flex justify-between gap-3 px-3 py-2">
                      <div className="min-w-0">
                        <p className="font-medium leading-snug">{ex.label}</p>
                        <p className="text-xs text-muted-foreground">
                          {cop(ex.revenue)} cobrado · costo {cop(ex.cost)}
                        </p>
                      </div>
                      <p className="shrink-0 tabular-nums">{cop(ex.margin)}</p>
                    </li>
                  ))}
                  <li className="flex justify-between px-3 py-2 text-xs font-medium">
                    <span>Margen adicionales</span>
                    <span className="tabular-nums">{cop(d.extras_margin ?? 0)}</span>
                  </li>
                </ul>
              </div>
            ) : null}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Sin datos para esta cita.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}

function FijosTab({
  yearMonth,
  locationId,
  locations,
}: {
  yearMonth: string;
  locationId: string | null;
  locations: { id: string; name: string }[];
}) {
  const qc = useQueryClient();
  const q = useQuery(fixedCostsQuery(yearMonth));
  const closeQ = useQuery(monthCloseStatusQuery(yearMonth));
  const monthClosed = !!closeQ.data?.closed;
  const staffQ = useQuery(staffQuery);
  const [draft, setDraft] = useState({ label: "", amount: "" });

  const saveMut = useMutation({
    mutationFn: async (entry: FixedCostEntry) =>
      updateFixedCostEntry(entry.id, {
        year_month: entry.year_month,
        category: entry.category || "otro",
        label: entry.label,
        amount: entry.amount,
        notes: entry.notes ?? null,
        location_id: entry.location_id || null,
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["finance-fixed-costs", yearMonth] });
      await qc.invalidateQueries({ queryKey: ["finance-month", yearMonth] });
      toast.success("Gasto actualizado");
    },
    onError: (e: Error) => toast.error(e.message || "No se pudo guardar"),
  });

  const createMut = useMutation({
    mutationFn: () =>
      createFixedCostEntry({
        year_month: yearMonth,
        category: "otro",
        label: draft.label.trim(),
        amount: Math.max(0, Number(draft.amount) || 0),
        notes: null,
        location_id: locationId,
      }),
    onSuccess: async () => {
      setDraft({ label: "", amount: "" });
      await qc.invalidateQueries({ queryKey: ["finance-fixed-costs", yearMonth] });
      await qc.invalidateQueries({ queryKey: ["finance-month", yearMonth] });
      toast.success("Gasto agregado");
    },
    onError: (e: Error) => toast.error(e.message || "No se pudo crear"),
  });

  const delMut = useMutation({
    mutationFn: (id: string) => deleteFixedCostEntry(id),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["finance-fixed-costs", yearMonth] });
      await qc.invalidateQueries({ queryKey: ["finance-month", yearMonth] });
      toast.success("Eliminado");
    },
    onError: (e: Error) => toast.error(e.message || "No se pudo eliminar"),
  });

  const visible = (q.data ?? []).filter((e) => {
    if (!locationId) return true;
    return e.location_id === locationId || !e.location_id;
  });
  const total = visible
    .filter((e) => !locationId || e.location_id === locationId)
    .reduce((a, e) => a + Number(e.amount || 0), 0);
  const hasNomina = visible.some((e) => {
    if (e.category === "nomina") return true;
    return /n[oó]mina|sueldo|payroll/i.test(`${e.category} ${e.label}`);
  });
  const staffOnPayroll = (staffQ.data ?? []).some(
    (s) => s.payment_mode === "fijo" || s.payment_mode === "mixto",
  );

  return (
    <>
      {monthClosed ? (
        <p className="rounded-2xl border border-border bg-secondary/40 px-4 py-3 text-sm text-muted-foreground">
          Mes cerrado · gastos en solo lectura.
        </p>
      ) : null}
      {locationId ? (
        <p className="rounded-2xl border border-border bg-secondary/40 px-4 py-3 text-sm text-muted-foreground">
          Asigná el gasto a esta sede para incluirlo en el resultado.
        </p>
      ) : null}
      {hasNomina && staffOnPayroll ? (
        <p className="rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
          Nómina acá = quien no tiene ficha en Personal.
        </p>
      ) : null}
      <StatCard icon={Wallet} label={`Total gastos ${yearMonth}`} value={cop(total)} tone="gold" />

      <SectionCard title="Gastos del mes">
        <div className="space-y-3">
          {visible.map((entry) => (
            <FixedCostRow
              key={entry.id}
              entry={entry}
              locations={locations}
              onSave={(next) => saveMut.mutate(next)}
              onDelete={() => delMut.mutate(entry.id)}
              busy={saveMut.isPending || delMut.isPending}
              readOnly={monthClosed}
            />
          ))}
          {!visible.length && !q.isLoading ? (
            <p className="text-sm text-muted-foreground">Todavía no hay gastos en este mes.</p>
          ) : null}
        </div>

        <div className="mt-4 grid gap-3 border-t border-border/60 pt-4 sm:grid-cols-[1fr_8rem_auto]">
          <Input
            className="h-10 rounded-xl"
            placeholder="Nombre (ej. Arriendo local)"
            value={draft.label}
            disabled={monthClosed}
            onChange={(e) => setDraft((d) => ({ ...d, label: e.target.value }))}
          />
          <Input
            className="h-10 rounded-xl"
            type="number"
            min={0}
            placeholder="Monto"
            value={draft.amount}
            disabled={monthClosed}
            onChange={(e) => setDraft((d) => ({ ...d, amount: e.target.value }))}
          />
          <Button
            type="button"
            className="h-10 rounded-xl"
            disabled={monthClosed || !draft.label.trim() || createMut.isPending}
            onClick={() => createMut.mutate()}
          >
            <Plus className="mr-1 h-4 w-4" />
            Agregar
          </Button>
        </div>
      </SectionCard>
    </>
  );
}

function FixedCostRow({
  entry,
  locations,
  onSave,
  onDelete,
  busy,
  readOnly = false,
}: {
  entry: FixedCostEntry;
  locations: { id: string; name: string }[];
  onSave: (e: FixedCostEntry) => void;
  onDelete: () => void;
  busy: boolean;
  readOnly?: boolean;
}) {
  const [amount, setAmount] = useState(String(entry.amount));
  const [label, setLabel] = useState(entry.label);

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border/70 px-3 py-2">
      <Input
        className="h-9 min-w-[10rem] flex-1 rounded-lg"
        value={label}
        disabled={readOnly || busy}
        onChange={(e) => setLabel(e.target.value)}
        onBlur={() => {
          if (readOnly) return;
          if (label.trim() && label !== entry.label) {
            onSave({ ...entry, label: label.trim() });
          }
        }}
      />
      <Input
        className="h-9 w-28 rounded-lg tabular-nums"
        type="number"
        min={0}
        value={amount}
        disabled={readOnly || busy}
        onChange={(e) => setAmount(e.target.value)}
        onBlur={() => {
          if (readOnly) return;
          const n = Math.max(0, Number(amount) || 0);
          if (n !== entry.amount) onSave({ ...entry, amount: n });
        }}
      />
      <select
        className="h-9 max-w-[11rem] rounded-lg border border-input bg-background px-2 text-sm"
        value={entry.location_id || ""}
        disabled={readOnly || busy}
        aria-label="Sede del gasto"
        onChange={(e) =>
          onSave({
            ...entry,
            label: label.trim() || entry.label,
            location_id: e.target.value || null,
          })
        }
      >
        <option value="">Toda la instalación</option>
        {locations.map((loc) => (
          <option key={loc.id} value={loc.id}>
            {loc.name}
          </option>
        ))}
      </select>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="h-9 w-9 text-destructive"
        disabled={readOnly || busy}
        title="Eliminar"
        onClick={onDelete}
      >
        <Trash2 className="h-4 w-4" />
      </Button>
    </div>
  );
}

const FIXED_CATEGORY_LABEL: Record<string, string> = {
  arriendo: "Arriendo",
  agua: "Agua",
  luz: "Luz / energía",
  internet: "Internet",
  nomina: "Nómina (quien no está en Staff)",
  otro: "Otros / día a día",
};

function prettyFijoLabel(e: { category: string; label: string }) {
  const cat = FIXED_CATEGORY_LABEL[e.category];
  if (e.category && e.category !== "otro" && cat) {
    const raw = e.label.trim().toLowerCase();
    if (raw === e.category || raw === cat.toLowerCase()) return cat;
    return `${cat} · ${e.label}`;
  }
  const label = e.label.trim();
  return label ? label.charAt(0).toUpperCase() + label.slice(1) : label;
}

function PnlLine({
  label,
  amount,
  kind = "plain",
  indent = false,
}: {
  label: string;
  amount: number;
  kind?: "plain" | "cost" | "total";
  indent?: boolean;
}) {
  const cost = kind === "cost";
  return (
    <div
      className={cn(
        "flex items-baseline justify-between gap-3 py-1.5 text-sm",
        kind === "total" && "border-t border-border/70 pt-2 font-medium",
        indent && "pl-3 text-xs text-muted-foreground",
      )}
    >
      <span className={kind === "total" ? "text-foreground" : undefined}>{label}</span>
      <span
        className={cn(
          "tabular-nums",
          cost && !indent && "text-destructive",
          kind === "total" && "font-display text-base font-bold text-foreground",
        )}
      >
        {cost ? `− ${cop(Math.abs(amount))}` : cop(amount)}
      </span>
    </div>
  );
}

function MesTab({
  yearMonth,
  locationId,
  selectedMods,
  modulesCsv,
}: {
  yearMonth: string;
  locationId: string | null;
  selectedMods: string[];
  modulesCsv?: string;
}) {
  const q = useQuery(monthFinanceQuery(yearMonth, locationId));
  const [pdfBusy, setPdfBusy] = useState(false);
  const d = q.data;
  const view = useMemo(() => viewMonthFinance(d, selectedMods), [d, selectedMods]);
  const sm = d?.service_margins;
  const costs = d?.cost_breakdown;
  const includeFixed = view.fixedInRo && d?.fixed_costs.included_in_operating !== false;
  const insumos = costs?.insumos ?? sm?.materials_cost ?? 0;
  const profesionales = costs?.profesionales ?? sm?.labor_cost ?? 0;
  const fijos = includeFixed ? (costs?.fijos ?? d?.fixed_costs.total ?? 0) : 0;
  const medios = costs?.medios ?? d?.payment_commissions?.total ?? 0;
  const canalesCargo =
    costs?.canales_cargo_cliente ?? d?.payment_commissions?.client_surcharge_total ?? 0;
  const canalesMargen =
    costs?.canales_margen ?? d?.payment_commissions?.channel_margin ?? canalesCargo - medios;
  const medioLines = d?.payment_commissions?.by_method ?? [];
  const extrasCost = costs?.adicionales_cost ?? sm?.extras_cost ?? 0;
  const extrasRev = sm?.extras_revenue ?? 0;
  const extrasMargin = sm?.extras_margin ?? 0;

  const pie = [
    { name: "Insumos", value: insumos, fill: "var(--chart-1)" },
    { name: "Profesionales", value: profesionales, fill: "var(--chart-2)" },
    { name: "Gastos fijos", value: fijos, fill: "var(--chart-3)" },
    { name: "Tarifa de medios", value: medios, fill: "var(--chart-4)" },
  ].filter((s) => s.value > 0);
  const pieTotal = pie.reduce((a, s) => a + s.value, 0);

  const fijoLines = [...(d?.fixed_costs.entries ?? [])]
    .map((e) => ({
      id: e.id,
      label: prettyFijoLabel(e),
      amount: Number(e.amount || 0),
    }))
    .sort((a, b) => b.amount - a.amount);

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-xs text-muted-foreground flex-1 min-w-[16rem]">
          RO ={" "}
          {view.allSelected
            ? "módulos ON − fijos"
            : `suma de ${view.selected.map((k) => REPORT_MODULE_LABEL[k as keyof typeof REPORT_MODULE_LABEL] || k).join(" + ")} (sin fijos)`}
          . Pendientes / por validar no entran.
        </p>
        {d?.closed ? (
          <span className="rounded-full bg-secondary px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            Cerrado
          </span>
        ) : (
          <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
            Abierto
          </span>
        )}
        <Button
          type="button"
          variant="outline"
          className="h-9 rounded-xl"
          disabled={pdfBusy || q.isLoading}
          onClick={async () => {
            setPdfBusy(true);
            try {
              await downloadMonthFinancePdf(yearMonth, locationId, "download", modulesCsv);
              toast.success("PDF descargado");
            } catch (e) {
              toast.error((e as Error)?.message || "No se pudo generar el PDF");
            } finally {
              setPdfBusy(false);
            }
          }}
        >
          Descargar PDF del mes
        </Button>
      </div>
      {locationId ? (
        <p className="rounded-2xl border border-border bg-secondary/40 px-4 py-3 text-sm text-muted-foreground">
          {d?.indicators.note || "Solo gastos de esta sede."}
        </p>
      ) : null}
      {q.isLoading ? <p className="text-sm text-muted-foreground">Cargando…</p> : null}
      {q.isError ? (
        <p className="text-sm text-destructive">
          {(q.error as Error)?.message || "No se pudo cargar el mes"}
        </p>
      ) : null}
      {d && sm ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              icon={Package}
              label="Insumos"
              value={cop(insumos)}
              hint="Shampoo, acond., accesorios de la cita"
              tone="gold"
            />
            <StatCard
              icon={Scissors}
              label="Profesionales"
              value={cop(profesionales)}
              hint="Comisión groomer / mixto"
              tone="primary"
            />
            <StatCard
              icon={Wallet}
              label="Gastos fijos"
              value={cop(fijos)}
              hint={
                includeFixed
                  ? "Arriendo, servicios, conductor, día a día"
                  : "De toda la instalación; no se restan acá"
              }
              tone="accent"
            />
            <StatCard
              icon={PiggyBank}
              label="Resultado operativo"
              value={cop(view.operatingResult)}
              tone="mint"
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
            <SectionCard title="Composición de costos">
              {pie.length ? (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pie}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={52}
                        outerRadius={84}
                        paddingAngle={2}
                      >
                        {pie.map((s) => (
                          <Cell key={s.name} fill={s.fill} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(v, name) => {
                          const n = Number(v);
                          const pct = pieTotal > 0 ? Math.round((n / pieTotal) * 100) : 0;
                          return [`${cop(n)} (${pct}%)`, String(name)];
                        }}
                      />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Todavía no hay costos en este mes.</p>
              )}
              <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                {pie.map((s) => (
                  <li key={s.name} className="flex justify-between gap-2">
                    <span>{s.name}</span>
                    <span className="tabular-nums text-foreground">{cop(s.value)}</span>
                  </li>
                ))}
              </ul>
              {fijoLines.length ? (
                <div className="mt-4 border-t border-border/60 pt-3">
                  <p className="mb-2 text-xs font-medium text-foreground">
                    Desglose de gastos fijos
                  </p>
                  <ul className="space-y-2">
                    {fijoLines.map((ln) => {
                      const pct = fijos > 0 ? Math.round((ln.amount / fijos) * 100) : 0;
                      return (
                        <li key={ln.id}>
                          <div className="flex justify-between gap-2 text-xs">
                            <span className="truncate text-muted-foreground">{ln.label}</span>
                            <span className="shrink-0 tabular-nums text-foreground">
                              {cop(ln.amount)}
                            </span>
                          </div>
                          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full rounded-full bg-[var(--chart-3)]"
                              style={{ width: `${Math.min(100, Math.max(pct, pct > 0 ? 4 : 0))}%` }}
                            />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}
              {medioLines.length ? (
                <div className="mt-4 border-t border-border/60 pt-3">
                  <p className="mb-2 text-xs font-medium text-foreground">
                    Medios de pago (tarifa / cargo / margen)
                  </p>
                  <ul className="space-y-2">
                    {medioLines.map((ln) => (
                      <li key={ln.code} className="space-y-0.5 text-xs">
                        <div className="flex justify-between gap-2">
                          <span className="truncate text-muted-foreground">
                            {ln.label} · {ln.sales_count} cobro{ln.sales_count === 1 ? "" : "s"}
                          </span>
                          <span className="shrink-0 tabular-nums text-foreground">
                            margen{" "}
                            {cop(ln.channel_margin ?? (ln.client_surcharge ?? 0) - ln.commission)}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2 text-muted-foreground">
                          <span>tarifa {cop(ln.commission)}</span>
                          <span>cargo {cop(ln.client_surcharge ?? 0)}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </SectionCard>

            <SectionCard title="Cuenta del mes">
              {view.selected.map((key) => {
                const block = view.modules[key];
                if (!block) return null;
                const label = REPORT_MODULE_LABEL[key as keyof typeof REPORT_MODULE_LABEL] || key;
                return (
                  <div key={key} className="mb-3 border-b border-border/50 pb-2 last:border-0">
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {label}
                    </p>
                    <PnlLine
                      label={Number(block.vat || 0) > 0 ? "Ingresos sin IVA" : "Ingresos"}
                      amount={block.revenue}
                    />
                    {Number(block.vat || 0) > 0 ? (
                      <p className="flex justify-between gap-2 pl-3 text-xs text-muted-foreground">
                        <span>IVA cobrado (no es ingreso)</span>
                        <span className="tabular-nums">{cop(block.vat)}</span>
                      </p>
                    ) : null}
                    <PnlLine label="Costos / fees" amount={block.cost} kind="cost" />
                    <PnlLine label={`Subtotal ${label}`} amount={block.subtotal} kind="total" />
                    {block.note ? (
                      <p className="pl-3 text-[11px] text-muted-foreground">{block.note}</p>
                    ) : null}
                  </div>
                );
              })}
              {view.selected.includes("spa") ? (
                <>
                  <PnlLine label="Cobrado en servicios (spa)" amount={sm.revenue} />
                  <PnlLine label="Insumos" amount={insumos} kind="cost" />
                  <PnlLine label="Profesionales (groomer)" amount={profesionales} kind="cost" />
                  <PnlLine label="Margen de citas" amount={sm.contribution_margin} kind="total" />
                  {extrasRev > 0 ? (
                    <>
                      <PnlLine label="Adicionales cobrados" amount={extrasRev} />
                      <PnlLine
                        label="Costo de compra (adicionales)"
                        amount={extrasCost}
                        kind="cost"
                      />
                      <PnlLine label="Margen adicionales" amount={extrasMargin} />
                    </>
                  ) : null}
                  <PnlLine label="Ventas de mostrador" amount={d.sales.mostrador} />
                  {(d.sales.mostrador_cost ?? 0) > 0 || d.sales.mostrador > 0 ? (
                    <PnlLine
                      label="Costo de compra (mostrador)"
                      amount={d.sales.mostrador_cost ?? 0}
                      kind="cost"
                      indent
                    />
                  ) : null}
                </>
              ) : null}
              {view.selected.includes("hotel") && (d.sales.hotel ?? 0) > 0 ? (
                <PnlLine label="Ventas hotel (cobradas)" amount={d.sales.hotel ?? 0} />
              ) : null}
              {view.selected.includes("veterinary") && (d.veterinary_charges?.cobradas ?? 0) > 0 ? (
                <PnlLine
                  label="Cargos veterinaria cobrados"
                  amount={d.veterinary_charges?.cobradas ?? 0}
                />
              ) : null}
              {includeFixed ? (
                <>
                  <PnlLine label="Gastos fijos" amount={fijos} kind="cost" />
                  {fijoLines.map((ln) => (
                    <PnlLine key={ln.id} label={ln.label} amount={ln.amount} kind="cost" indent />
                  ))}
                </>
              ) : (
                <p className="pl-3 text-[11px] text-muted-foreground">
                  Vista filtrada: gastos fijos no restan al RO.
                </p>
              )}
              {view.allSelected ? (
                <>
                  <PnlLine label="Cargo canales (cliente)" amount={canalesCargo} />
                  <PnlLine label="Tarifa de medios (costo)" amount={medios} kind="cost" />
                  {canalesCargo > 0 || medios > 0 ? (
                    <PnlLine label="Margen de canales" amount={canalesMargen} />
                  ) : null}
                </>
              ) : null}
              <PnlLine label="Resultado operativo" amount={view.operatingResult} kind="total" />
            </SectionCard>
          </div>

          <SectionCard title="Indicadores (informativos)">
            <ul className="space-y-2 text-sm">
              <li>
                Margen medio por cita:{" "}
                <span className="font-medium tabular-nums">
                  {cop(d.indicators.avg_contribution_margin)}
                </span>
              </li>
              <li>
                Citas para cubrir fijos (break-even):{" "}
                <span className="font-medium tabular-nums">
                  {d.indicators.breakeven_appointments ?? "—"}
                </span>
              </li>
              <li>
                Prorrateo fijos / cita:{" "}
                <span className="tabular-nums font-medium">
                  {d.indicators.proration_fixed_per_appointment != null
                    ? cop(d.indicators.proration_fixed_per_appointment)
                    : "—"}
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {d.indicators.note}
                </span>
              </li>
            </ul>
          </SectionCard>
        </>
      ) : null}
    </>
  );
}

function CierreTab({
  yearMonth,
  locationId,
  modulesCsv,
}: {
  yearMonth: string;
  locationId: string | null;
  modulesCsv?: string;
}) {
  const qc = useQueryClient();
  const monthQ = useQuery(monthFinanceQuery(yearMonth, locationId));
  const historyQ = useQuery(monthClosesQuery());
  const [confirm, setConfirm] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);

  const closed = !!monthQ.data?.closed;
  const sm = monthQ.data?.service_margins;
  const sales = monthQ.data?.sales;
  const fijos = monthQ.data?.fixed_costs?.total ?? 0;

  const closeMut = useMutation({
    mutationFn: () =>
      closeFinanceMonth(yearMonth, {
        location_id: locationId,
        notes: null,
      }),
    onSuccess: async () => {
      setConfirm(false);
      await qc.invalidateQueries({ queryKey: ["finance-month"] });
      await qc.invalidateQueries({ queryKey: ["finance-month-closes"] });
      await qc.invalidateQueries({ queryKey: ["finance-month-close-status"] });
      await qc.invalidateQueries({ queryKey: ["finance-fixed-costs", yearMonth] });
      toast.success(`Mes ${yearMonth} cerrado`);
    },
    onError: (e: Error) => toast.error(e.message || "No se pudo cerrar el mes"),
  });

  const downloadPdf = async () => {
    setPdfBusy(true);
    try {
      await downloadMonthFinancePdf(yearMonth, locationId, "download", modulesCsv);
      toast.success("PDF descargado");
    } catch (e) {
      toast.error((e as Error)?.message || "No se pudo generar el PDF");
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <>
      <p className="text-xs text-muted-foreground">
        Al cerrar se congela el resultado y las reglas de medios de este mes.
      </p>

      <div className="flex flex-wrap items-center gap-2">
        {closed ? (
          <span className="rounded-full bg-secondary px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            Cerrado
          </span>
        ) : (
          <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
            Abierto
          </span>
        )}
        <Button
          type="button"
          variant="outline"
          className="h-9 rounded-xl"
          disabled={pdfBusy}
          onClick={() => void downloadPdf()}
        >
          Descargar PDF del mes
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          icon={DollarSign}
          label="Ingresos citas"
          value={cop(Number(sales?.cita ?? 0))}
          tone="accent"
        />
        <StatCard
          icon={Scissors}
          label="Labor (agenda)"
          value={cop(Number(sm?.labor_cost ?? 0))}
          tone="primary"
        />
        <StatCard icon={Wallet} label="Gastos fijos" value={cop(Number(fijos))} tone="gold" />
      </div>

      <SectionCard title={`Cerrar ${yearMonth}`}>
        <ul className="space-y-2 text-sm">
          <li className="flex items-start gap-2">
            <input
              id="confirm-close"
              type="checkbox"
              className="mt-1"
              checked={confirm}
              disabled={closed || closeMut.isPending}
              onChange={(e) => setConfirm(e.target.checked)}
            />
            <label htmlFor="confirm-close" className="leading-snug">
              Entiendo que no se aplicarán cambios futuros de medios a este mes
            </label>
          </li>
        </ul>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            type="button"
            className="rounded-xl"
            disabled={closed || !confirm || closeMut.isPending}
            onClick={() => closeMut.mutate()}
          >
            {closed ? `Mes ${yearMonth} ya cerrado` : `Cerrar ${yearMonth}`}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="rounded-xl"
            disabled={pdfBusy}
            onClick={() => void downloadPdf()}
          >
            Descargar PDF del mes
          </Button>
        </div>
        {monthQ.data?.close?.closed_at ? (
          <p className="mt-3 text-xs text-muted-foreground">
            Cerrado el {shortDate(monthQ.data.close.closed_at)}
            {monthQ.data.close.closed_by_email ? ` · ${monthQ.data.close.closed_by_email}` : ""}
          </p>
        ) : null}
      </SectionCard>

      <SectionCard title="Historial de cierres">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[28rem] text-left text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th className="py-2 pr-3 font-medium">Mes</th>
                <th className="py-2 pr-3 font-medium">Estado</th>
                <th className="py-2 pr-3 font-medium">Cerrado por</th>
                <th className="py-2 pr-3 font-medium">PDF</th>
              </tr>
            </thead>
            <tbody>
              {(historyQ.data?.items ?? []).map((row) => (
                <tr key={row.year_month} className="border-t border-border/60">
                  <td className="py-2 pr-3 tabular-nums">{row.year_month}</td>
                  <td className="py-2 pr-3">
                    <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Cerrado
                    </span>
                  </td>
                  <td className="py-2 pr-3 text-muted-foreground">
                    {row.closed_by_email || "—"}
                    {row.closed_at ? (
                      <span className="block text-xs">{shortDate(row.closed_at)}</span>
                    ) : null}
                  </td>
                  <td className="py-2 pr-3">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 rounded-lg"
                      onClick={async () => {
                        try {
                          await downloadMonthFinancePdf(row.year_month, locationId, "download");
                        } catch (e) {
                          toast.error((e as Error)?.message || "PDF no disponible");
                        }
                      }}
                    >
                      PDF
                    </Button>
                  </td>
                </tr>
              ))}
              {!historyQ.isLoading && !(historyQ.data?.items ?? []).length ? (
                <tr>
                  <td colSpan={4} className="py-3 text-sm text-muted-foreground">
                    Todavía no hay meses cerrados.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </>
  );
}
