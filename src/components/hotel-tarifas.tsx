import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouteContext } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { normalizeRole } from "@/lib/roles";
import { AppShell } from "@/components/app-shell";
import { HotelColegioPlans } from "@/components/hotel-colegio-plans";
import { Button } from "@/components/ui/button";

type SeasonKind = "high" | "low" | "normal";
type AdjustKind = "pct" | "amount";

type Season = {
  start: string;
  end: string;
  kind: SeasonKind;
  adjust_kind: AdjustKind;
  adjust_value: number;
};

type CalendarDay = {
  date: string;
  base: number;
  effective: number;
  kind: string;
  high: boolean;
  low: boolean;
  festivo: boolean;
};

type PricingPayload = {
  currency: string;
  timezone: string;
  unit_label: string;
  unit_label_plural: string;
  prices: Record<string, number>;
  hours: Record<string, string>;
  rules: {
    seventh_night_free?: boolean;
    multi_pet?: Record<string, number>;
    festivo_pct?: number;
  };
  seasons: Season[];
  holidays_extra: string[];
  holidays_disabled: string[];
  persisted: boolean;
  calendar_year?: number;
  calendar_month?: number;
  calendar_days?: CalendarDay[];
  note?: string | null;
};

type TabId = "estadia" | "colegio" | "reglas";

const PRICE_ROWS: { key: string; label: string; tab: TabId }[] = [
  { key: "noche", label: "Solo noche", tab: "estadia" },
  { key: "pack", label: "Pack día + noche", tab: "estadia" },
  { key: "noche_mat", label: "Noche matriculado", tab: "estadia" },
  { key: "pack_mat", label: "Pack matriculado", tab: "estadia" },
  { key: "colegio_dia", label: "Colegio 1 día", tab: "colegio" },
];

const DAY_LABELS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"] as const;

function money(n: number | undefined): string {
  if (n == null) return "—";
  return n.toLocaleString("es-CO");
}

function monthTitle(year: number, month: number): string {
  const d = new Date(Date.UTC(year, month - 1, 1));
  return d.toLocaleDateString("es-CO", { month: "long", year: "numeric", timeZone: "UTC" });
}

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function parseYmd(s: string): Date {
  const parts = s.split("-").map(Number);
  const y = parts[0] ?? 2026;
  const m = parts[1] ?? 1;
  const day = parts[2] ?? 1;
  return new Date(Date.UTC(y, m - 1, day));
}

function daysInRange(start: string, end: string): string[] {
  const out: string[] = [];
  let cur = parseYmd(start);
  const last = parseYmd(end);
  while (cur <= last) {
    out.push(ymd(cur));
    cur = new Date(cur.getTime() + 86400000);
  }
  return out;
}

function previewEffective(
  base: number,
  kind: SeasonKind,
  adjustKind: AdjustKind,
  adjustValue: number,
  festivo: boolean,
  festivoPct: number,
): number {
  let v = base;
  if (kind !== "normal") {
    if (adjustKind === "pct") v = Math.max(0, Math.round(v * (1 + adjustValue / 100)));
    else v = Math.max(0, Math.round(v + adjustValue));
  }
  if (festivo && festivoPct) v = Math.max(0, Math.round(v * (1 + festivoPct / 100)));
  return v;
}

export function HotelTarifas({ embedded = false }: { embedded?: boolean }) {
  const { user } = useRouteContext({ from: "/_authenticated" });
  const isAdmin = normalizeRole(user?.role) === "admin";
  const qc = useQueryClient();

  const today = useMemo(() => new Date(), []);
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [tab, setTab] = useState<TabId>("estadia");

  const pricing = useQuery({
    queryKey: ["hotel-pricing", year, month],
    queryFn: () =>
      api<PricingPayload>(`/hotel/pricing?year=${year}&month=${month}`),
  });

  const [prices, setPrices] = useState<Record<string, number>>({});
  const [hours, setHours] = useState<Record<string, string>>({});
  const [rules, setRules] = useState<PricingPayload["rules"]>({});
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [holidaysExtra, setHolidaysExtra] = useState<string[]>([]);
  const [holidaysDisabled, setHolidaysDisabled] = useState<string[]>([]);
  const [unitLabel, setUnitLabel] = useState("Habitación");
  const [unitPlural, setUnitPlural] = useState("Habitaciones");

  const [selStart, setSelStart] = useState<string | null>(null);
  const [selEnd, setSelEnd] = useState<string | null>(null);
  const [draftKind, setDraftKind] = useState<SeasonKind>("high");
  const [draftAdjustKind, setDraftAdjustKind] = useState<AdjustKind>("pct");
  const [draftAdjustValue, setDraftAdjustValue] = useState(20);

  useEffect(() => {
    const d = pricing.data;
    if (!d) return;
    setPrices({ ...d.prices });
    setHours({ ...d.hours });
    setRules({ ...(d.rules || {}) });
    setSeasons([...(d.seasons || [])]);
    setHolidaysExtra([...(d.holidays_extra || [])]);
    setHolidaysDisabled([...(d.holidays_disabled || [])]);
    setUnitLabel(d.unit_label);
    setUnitPlural(d.unit_label_plural);
  }, [pricing.data]);

  const save = useMutation({
    mutationFn: () =>
      api<PricingPayload>("/hotel/pricing", {
        method: "PUT",
        // `api()` ya hace JSON.stringify: pasar objeto, no string (doble encode → 422).
        body: {
          prices,
          hours,
          rules,
          seasons,
          holidays_extra: holidaysExtra,
          holidays_disabled: holidaysDisabled,
          unit_label: unitLabel,
          unit_label_plural: unitPlural,
        },
      }),
    onSuccess: () => {
      toast.success("Tarifas guardadas");
      void qc.invalidateQueries({ queryKey: ["hotel-pricing"] });
    },
    onError: (err: Error) => {
      toast.error(err.message || "No se pudo guardar");
    },
  });

  const dayMap = useMemo(() => {
    const m = new Map<string, CalendarDay>();
    for (const d of pricing.data?.calendar_days || []) m.set(d.date, d);
    return m;
  }, [pricing.data?.calendar_days]);

  const gridCells = useMemo(() => {
    const first = new Date(Date.UTC(year, month - 1, 1));
    // Monday=0 … Sunday=6
    const weekday = (first.getUTCDay() + 6) % 7;
    const daysCount = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const cells: ({ kind: "empty" } | { kind: "day"; date: string; day: number })[] = [];
    for (let i = 0; i < weekday; i++) cells.push({ kind: "empty" });
    for (let day = 1; day <= daysCount; day++) {
      const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      cells.push({ kind: "day", date, day });
    }
    return cells;
  }, [year, month]);

  function shiftMonth(delta: number) {
    let m = month + delta;
    let y = year;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    setYear(y);
    setMonth(m);
  }

  function onDayClick(date: string) {
    if (!isAdmin) return;
    if (!selStart || (selStart && selEnd)) {
      setSelStart(date);
      setSelEnd(null);
      return;
    }
    if (date < selStart) {
      setSelEnd(selStart);
      setSelStart(date);
    } else {
      setSelEnd(date);
    }
  }

  function applySeasonDraft() {
    if (!selStart) return;
    const end = selEnd || selStart;
    const next: Season = {
      start: selStart,
      end,
      kind: draftKind,
      adjust_kind: draftKind === "normal" ? "pct" : draftAdjustKind,
      adjust_value: draftKind === "normal" ? 0 : draftAdjustValue,
    };
    // Replace overlapping same range or append
    const filtered = seasons.filter(
      (s) => !(s.start === next.start && s.end === next.end),
    );
    setSeasons([...filtered, next]);
    toast.message("Temporada en borrador — guardá para persistir");
  }

  const rangePreview = useMemo(() => {
    if (!selStart) return null;
    const end = selEnd || selStart;
    const base = prices["noche"] ?? 55_000;
    const festPct = Number(rules.festivo_pct ?? 15);
    const sample = dayMap.get(selStart);
    const eff = previewEffective(
      base,
      draftKind,
      draftAdjustKind,
      draftAdjustValue,
      Boolean(sample?.festivo),
      festPct,
    );
    return { start: selStart, end, base, effective: eff, days: daysInRange(selStart, end).length };
  }, [selStart, selEnd, prices, draftKind, draftAdjustKind, draftAdjustValue, dayMap, rules.festivo_pct]);

  const data = pricing.data;

  const body = (
    <>
      {pricing.isLoading ? (
        <p className="text-sm text-muted-foreground">Cargando tarifas…</p>
      ) : pricing.isError ? (
        <p className="text-sm text-destructive" role="alert">
          No se pudieron cargar las tarifas.
        </p>
      ) : (
        <div className="grid gap-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground" aria-live="polite">
              {data?.timezone}
              {data?.persisted ? " · guardado" : " · semilla (aún no guardado)"}
              {" · "}
              {unitLabel}/{unitPlural}
            </p>
            {isAdmin ? (
              <Button
                type="button"
                disabled={save.isPending}
                onClick={() => save.mutate()}
              >
                {save.isPending ? "Guardando…" : "Guardar cambios"}
              </Button>
            ) : (
              <p className="text-xs text-muted-foreground">Solo lectura (admin edita)</p>
            )}
          </div>

          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Secciones tarifas">
            {(
              [
                ["estadia", "Estadía"],
                ["colegio", "Colegio"],
                ["reglas", "Reglas"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                className={`rounded-full px-3 py-1.5 text-sm ${
                  tab === id
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground"
                }`}
                onClick={() => setTab(id)}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === "estadia" ? (
            <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
              <section className="rounded-2xl border bg-card p-4 shadow-soft">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Mes anterior"
                    onClick={() => shiftMonth(-1)}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <h2 className="font-display text-lg font-semibold capitalize text-primary">
                    {monthTitle(year, month)}
                  </h2>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Mes siguiente"
                    onClick={() => shiftMonth(1)}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
                <div
                  className="mb-1 grid grid-cols-7 gap-1 text-center text-[0.7rem] text-muted-foreground"
                  aria-hidden
                >
                  {DAY_LABELS.map((d) => (
                    <span key={d}>{d}</span>
                  ))}
                </div>
                <div
                  className="grid grid-cols-7 gap-1"
                  role="grid"
                  aria-label={`Calendario ${monthTitle(year, month)}`}
                >
                  {gridCells.map((cell, idx) => {
                    if (cell.kind === "empty") {
                      return <div key={`e-${idx}`} className="aspect-square" />;
                    }
                    const info = dayMap.get(cell.date);
                    const inSel =
                      selStart &&
                      cell.date >= selStart &&
                      cell.date <= (selEnd || selStart);
                    const labelParts = [
                      `Día ${cell.day}`,
                      info?.high ? "temporada alta" : null,
                      info?.low ? "temporada baja" : null,
                      info?.festivo ? "festivo" : null,
                      info ? `$${money(info.effective)}` : null,
                      inSel ? "seleccionado" : null,
                    ].filter(Boolean);
                    return (
                      <button
                        key={cell.date}
                        type="button"
                        role="gridcell"
                        aria-label={labelParts.join(", ")}
                        aria-selected={Boolean(inSel)}
                        disabled={!isAdmin}
                        onClick={() => onDayClick(cell.date)}
                        className={`flex aspect-square flex-col items-center justify-center rounded-lg border text-sm tabular-nums ${
                          info?.festivo
                            ? "border-red-300 bg-red-50"
                            : info?.high
                              ? "border-amber-300 bg-amber-50"
                              : info?.low
                                ? "border-sky-300 bg-sky-50"
                                : "border-border bg-background"
                        } ${inSel ? "outline outline-2 outline-primary" : ""} ${
                          isAdmin ? "cursor-pointer" : "cursor-default opacity-90"
                        }`}
                      >
                        <span>{cell.day}</span>
                        <span className="text-[0.55rem] text-muted-foreground">
                          {info ? `${Math.round(info.effective / 1000)}k` : ""}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
                  <span>Base</span>
                  <span className="text-amber-700">Alta</span>
                  <span className="text-sky-700">Baja</span>
                  <span className="text-red-700">Festivo CO</span>
                </div>
              </section>

              <section className="rounded-2xl border bg-card p-4 shadow-soft">
                <h2 className="mb-2 font-display text-base font-semibold text-primary">
                  Rango seleccionado
                </h2>
                {!selStart ? (
                  <p className="text-sm text-muted-foreground">
                    Tocá un día o un rango en el calendario.
                  </p>
                ) : (
                  <div className="space-y-3 text-sm">
                    <p>
                      {selStart}
                      {selEnd && selEnd !== selStart ? ` → ${selEnd}` : ""}
                      {rangePreview ? ` · ${rangePreview.days} día(s)` : ""}
                    </p>
                    <fieldset disabled={!isAdmin} className="space-y-3">
                      <label className="block">
                        <span className="mb-1 block text-xs font-semibold">Temporada</span>
                        <select
                          className="w-full rounded-md border px-2 py-1.5"
                          value={draftKind}
                          onChange={(e) => setDraftKind(e.target.value as SeasonKind)}
                        >
                          <option value="high">Alta</option>
                          <option value="low">Baja</option>
                          <option value="normal">Normal</option>
                        </select>
                      </label>
                      {draftKind !== "normal" ? (
                        <>
                          <label className="block">
                            <span className="mb-1 block text-xs font-semibold">
                              Tipo de ajuste
                            </span>
                            <select
                              className="w-full rounded-md border px-2 py-1.5"
                              value={draftAdjustKind}
                              onChange={(e) =>
                                setDraftAdjustKind(e.target.value as AdjustKind)
                              }
                            >
                              <option value="pct">Porcentaje (%)</option>
                              <option value="amount">Valor fijo (COP)</option>
                            </select>
                          </label>
                          <label className="block">
                            <span className="mb-1 block text-xs font-semibold">
                              {draftAdjustKind === "pct"
                                ? "Porcentaje (+/−)"
                                : "Monto COP (+/−)"}
                            </span>
                            <input
                              type="number"
                              className="w-full rounded-md border px-2 py-1.5 tabular-nums"
                              value={draftAdjustValue}
                              onChange={(e) =>
                                setDraftAdjustValue(Number(e.target.value))
                              }
                            />
                          </label>
                        </>
                      ) : null}
                    </fieldset>
                    {rangePreview ? (
                      <div className="rounded-xl border border-violet-200 bg-violet-50 p-3">
                        <p className="text-xs text-muted-foreground">Base noche</p>
                        <p>${money(rangePreview.base)}</p>
                        <p className="mt-2 text-xs text-muted-foreground">Preview efectivo</p>
                        <p className="text-lg font-semibold text-primary">
                          ${money(rangePreview.effective)} / noche
                        </p>
                      </div>
                    ) : null}
                    {isAdmin ? (
                      <Button type="button" className="w-full" onClick={applySeasonDraft}>
                        Aplicar al borrador
                      </Button>
                    ) : null}
                  </div>
                )}

                <div className="mt-4 space-y-2 border-t pt-3">
                  <h3 className="text-sm font-semibold">Precios estadía</h3>
                  {PRICE_ROWS.filter((r) => r.tab === "estadia").map((row) => (
                    <label
                      key={row.key}
                      className="flex items-center justify-between gap-2 text-sm"
                    >
                      <span>{row.label}</span>
                      <input
                        type="number"
                        disabled={!isAdmin}
                        className="w-28 rounded-md border px-2 py-1 text-right tabular-nums"
                        value={prices[row.key] ?? ""}
                        onChange={(e) =>
                          setPrices((p) => ({
                            ...p,
                            [row.key]: Number(e.target.value),
                          }))
                        }
                        aria-label={row.label}
                      />
                    </label>
                  ))}
                  <label className="flex items-center justify-between gap-2 text-sm">
                    <span>Check-in hotel</span>
                    <input
                      type="time"
                      disabled={!isAdmin}
                      className="rounded-md border px-2 py-1 tabular-nums"
                      value={hours["hotel_check_in"] || ""}
                      onChange={(e) =>
                        setHours((h) => ({ ...h, hotel_check_in: e.target.value }))
                      }
                    />
                  </label>
                  <label className="flex items-center justify-between gap-2 text-sm">
                    <span>Check-out hotel</span>
                    <input
                      type="time"
                      disabled={!isAdmin}
                      className="rounded-md border px-2 py-1 tabular-nums"
                      value={hours["hotel_check_out"] || ""}
                      onChange={(e) =>
                        setHours((h) => ({ ...h, hotel_check_out: e.target.value }))
                      }
                    />
                  </label>
                </div>
              </section>
            </div>
          ) : null}

          {tab === "colegio" ? (
            <div className="grid max-w-3xl gap-4">
              <HotelColegioPlans isAdmin={isAdmin} />
              <section
                className="space-y-3 rounded-2xl border bg-card p-4 shadow-soft"
                aria-labelledby="colegio-dia-title"
              >
                <h3 id="colegio-dia-title" className="text-sm font-semibold">
                  Día suelto y horarios
                </h3>
                {PRICE_ROWS.filter((r) => r.tab === "colegio").map((row) => (
                  <label
                    key={row.key}
                    className="flex items-center justify-between gap-2 text-sm"
                  >
                    <span>{row.label} · precio suelto por día asistido</span>
                    <input
                      type="number"
                      disabled={!isAdmin}
                      className="w-28 rounded-md border px-2 py-1 text-right tabular-nums"
                      value={prices[row.key] ?? ""}
                      onChange={(e) =>
                        setPrices((p) => ({ ...p, [row.key]: Number(e.target.value) }))
                      }
                      aria-label={row.label}
                    />
                  </label>
                ))}
                <label className="flex items-center justify-between gap-2 text-sm">
                  <span>Entrada colegio</span>
                  <input
                    type="time"
                    disabled={!isAdmin}
                    className="rounded-md border px-2 py-1"
                    value={hours["colegio_in"] || ""}
                    onChange={(e) =>
                      setHours((h) => ({ ...h, colegio_in: e.target.value }))
                    }
                  />
                </label>
                <label className="flex items-center justify-between gap-2 text-sm">
                  <span>Salida colegio</span>
                  <input
                    type="time"
                    disabled={!isAdmin}
                    className="rounded-md border px-2 py-1"
                    value={hours["colegio_out"] || ""}
                    onChange={(e) =>
                      setHours((h) => ({ ...h, colegio_out: e.target.value }))
                    }
                  />
                </label>
                {isAdmin ? (
                  <p className="text-xs text-muted-foreground">
                    Precio suelto y horarios se guardan con «Guardar cambios». Los planes se
                    guardan solos al confirmarlos.
                  </p>
                ) : null}
              </section>
            </div>
          ) : null}

          {tab === "reglas" ? (
            <section className="max-w-xl space-y-3 rounded-2xl border bg-card p-4 shadow-soft">
              <label className="flex items-center justify-between gap-2 text-sm">
                <span>6 noches pagas → 7ª gratis</span>
                <input
                  type="checkbox"
                  disabled={!isAdmin}
                  checked={Boolean(rules.seventh_night_free)}
                  onChange={(e) =>
                    setRules((r) => ({ ...r, seventh_night_free: e.target.checked }))
                  }
                />
              </label>
              {(["2", "3", "4"] as const).map((k) => (
                <label
                  key={k}
                  className="flex items-center justify-between gap-2 text-sm"
                >
                  <span>
                    Multi-mascota {k}
                    {k === "4" ? "+" : ""} (%)
                  </span>
                  <input
                    type="number"
                    disabled={!isAdmin}
                    className="w-24 rounded-md border px-2 py-1 text-right"
                    value={Math.round(Number(rules.multi_pet?.[k] ?? 0) * 100)}
                    onChange={(e) =>
                      setRules((r) => ({
                        ...r,
                        multi_pet: {
                          ...(r.multi_pet || {}),
                          [k]: Number(e.target.value) / 100,
                        },
                      }))
                    }
                    aria-label={`Descuento ${k} mascotas`}
                  />
                </label>
              ))}
              <label className="flex items-center justify-between gap-2 text-sm">
                <span>Recargo festivo CO (%)</span>
                <input
                  type="number"
                  disabled={!isAdmin}
                  className="w-24 rounded-md border px-2 py-1 text-right"
                  value={rules.festivo_pct ?? 15}
                  onChange={(e) =>
                    setRules((r) => ({ ...r, festivo_pct: Number(e.target.value) }))
                  }
                />
              </label>
              <label className="flex items-center justify-between gap-2 text-sm">
                <span>Nombre unidad</span>
                <input
                  type="text"
                  disabled={!isAdmin}
                  className="w-40 rounded-md border px-2 py-1"
                  value={unitLabel}
                  onChange={(e) => setUnitLabel(e.target.value)}
                />
              </label>
              <label className="flex items-center justify-between gap-2 text-sm">
                <span>Plural</span>
                <input
                  type="text"
                  disabled={!isAdmin}
                  className="w-40 rounded-md border px-2 py-1"
                  value={unitPlural}
                  onChange={(e) => setUnitPlural(e.target.value)}
                />
              </label>
              {seasons.length ? (
                <div className="border-t pt-3">
                  <p className="mb-2 text-xs font-semibold text-muted-foreground">
                    Temporadas en borrador ({seasons.length})
                  </p>
                  <ul className="space-y-1 text-xs">
                    {seasons.map((s) => (
                      <li key={`${s.start}-${s.end}-${s.kind}`}>
                        {s.start}→{s.end} · {s.kind} ·{" "}
                        {s.adjust_kind === "pct"
                          ? `${s.adjust_value}%`
                          : `$${money(s.adjust_value)}`}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>
          ) : null}
        </div>
      )}
    </>
  );
  if (embedded) return body;
  return (
    <AppShell title="Tarifas" subtitle="Hotel · precios, horarios y temporadas">
      {body}
    </AppShell>
  );
}
