import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouteContext } from "@tanstack/react-router";
import { api, ApiError } from "@/lib/api";
import { normalizeRole } from "@/lib/roles";
import { getLocations } from "@/lib/spa-queries";
import {
  assignTargetLabel,
  isSafeMapsUrl,
  localIsoDate,
  picoBannerLine,
  picoBlockMessage,
  picoTag,
  routeMetaLine,
  stepPosition,
  tipoLabel,
  vehicleSummary,
  type Pico,
  type PicoDay,
} from "@/lib/hotel-rutas";
import { AppShell } from "@/components/app-shell";
import { RutasFlota, type FleetVehicle } from "@/components/rutas-flota";
import { Empty } from "@/components/ui-kit";
import { Button } from "@/components/ui/button";

type Stop = {
  id: string;
  sort_order: number;
  pet_name: string;
  owner_display?: string | null;
  address_text?: string | null;
  address_url?: string | null;
  stop_kind: "pickup" | "dropoff" | "domicilio";
  note?: string | null;
};

type Route = {
  id: string;
  name: string;
  origin_label?: string | null;
  vehicle_id: string | null;
  vehicle: {
    id: string;
    marca?: string | null;
    modelo?: string | null;
    placa?: string | null;
    tipo?: string | null;
    driver_name?: string | null;
    cupo_mascotas?: number | null;
    activo: boolean;
  } | null;
  pico: Pico | null;
  over_capacity: boolean;
  stops: Stop[];
  maps: { url: string | null; warnings: string[]; truncated: boolean };
  whatsapp_text: string;
};

type Candidate = {
  reservation_id: string;
  pet_name: string;
  owner_display?: string | null;
  address_text?: string | null;
  stop_kind: Stop["stop_kind"];
};

type DayView = {
  routes: Route[];
  unassigned: Candidate[];
  vehicles: FleetVehicle[];
  pico_day: PicoDay[];
  auto_assign?: { message: string };
};

/** Cambio de vehículo/creación frenado por pico y placa; el admin puede insistir. */
type PicoBlock = {
  message: string;
  retry: () => void;
};

const KIND_LABEL: Record<Stop["stop_kind"], string> = {
  pickup: "Recogida",
  dropoff: "Entrega",
  domicilio: "Domicilio",
};

const TAG_TONE = {
  warn: "border-amber-500 text-amber-800",
  ok: "border-emerald-600 text-emerald-800",
  muted: "text-muted-foreground",
} as const;

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function vehicleOption(v: FleetVehicle): string {
  return `${vehicleSummary(v)} · ${v.driver_name ?? "sin conductor"}${
    v.pico.status === "restricted" ? " · pico ese día" : ""
  }`;
}

export function HotelRutas() {
  const qc = useQueryClient();
  const { user } = useRouteContext({ from: "/_authenticated" });
  const isAdmin = normalizeRole(user?.role) === "admin";
  const [date, setDate] = useState(() => localIsoDate());
  const [locationId, setLocationId] = useState("");
  const [routeId, setRouteId] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picoBlock, setPicoBlock] = useState<PicoBlock | null>(null);
  const [newRoute, setNewRoute] = useState<{ name: string; vehicleId: string } | null>(null);
  const [rename, setRename] = useState<string | null>(null);

  const locations = useQuery({ queryKey: ["locations"], queryFn: getLocations });
  const locs = locations.data?.items ?? [];
  const activeLocation = locationId || locs.find((l) => l.is_primary)?.id || locs[0]?.id || "";
  const locationName = locs.find((l) => l.id === activeLocation)?.name;

  const key = ["hotel-rutas", date, activeLocation] as const;
  const day = useQuery({
    queryKey: key,
    enabled: Boolean(activeLocation && date),
    queryFn: () =>
      api<DayView>(
        `/logistics/routes?service_date=${encodeURIComponent(date)}&location_id=${encodeURIComponent(activeLocation)}`,
      ),
  });
  const routes = day.data?.routes ?? [];
  const vehicles = day.data?.vehicles ?? [];
  const pool = day.data?.unassigned ?? [];
  const route = routes.find((r) => r.id === routeId) ?? routes[0];
  const isToday = date === localIsoDate();

  useEffect(() => {
    if (route && route.id !== routeId) setRouteId(route.id);
  }, [route, routeId]);

  const onOk = (data: DayView) => {
    setError(null);
    setPicoBlock(null);
    qc.setQueryData(key, data);
    void qc.invalidateQueries({ queryKey: ["rutas-flota"] });
  };

  const onErr = (e: unknown, retry?: (override: boolean) => void) => {
    const block = e instanceof ApiError && e.status === 409 ? picoBlockMessage(e.detail) : null;
    if (block && retry) {
      setError(null);
      setPicoBlock({ message: block, retry: () => retry(true) });
      return;
    }
    setPicoBlock(null);
    setError(e instanceof Error ? e.message : "No se pudo completar la acción");
  };

  const auto = useMutation({
    mutationFn: () =>
      api<DayView>("/logistics/routes/auto-assign", {
        body: { service_date: date, location_id: activeLocation },
      }),
    onSuccess: (data) => {
      onOk(data);
      setNotice(data.auto_assign?.message ?? null);
    },
    onError: (e) => onErr(e),
  });

  const create = useMutation({
    mutationFn: (v: { name: string; vehicleId: string; override: boolean }) =>
      api<Route>("/logistics/routes", {
        body: {
          service_date: date,
          location_id: activeLocation,
          name: v.name,
          vehicle_id: v.vehicleId || null,
          override_pico: v.override,
        },
      }),
    onSuccess: (created) => {
      setNewRoute(null);
      setRouteId(created.id);
      setNotice(`Recorrido «${created.name}» creado.`);
      setError(null);
      setPicoBlock(null);
      void qc.invalidateQueries({ queryKey: key });
    },
    onError: (e, v) => onErr(e, (override) => create.mutate({ ...v, override })),
  });

  const setVehicle = useMutation({
    mutationFn: (v: { vehicleId: string; override: boolean }) =>
      api<DayView>(`/logistics/routes/${route!.id}/vehicle`, {
        method: "PUT",
        body: { vehicle_id: v.vehicleId || null, override_pico: v.override },
      }),
    onSuccess: onOk,
    onError: (e, v) => onErr(e, (override) => setVehicle.mutate({ ...v, override })),
  });

  const renameRoute = useMutation({
    mutationFn: (name: string) =>
      api<DayView>(`/logistics/routes/${route!.id}`, { method: "PATCH", body: { name } }),
    onSuccess: (data) => {
      onOk(data);
      setRename(null);
    },
    onError: (e) => onErr(e),
  });

  const move = useMutation({
    mutationFn: (v: { stopId: string; toRouteId?: string; position: number }) =>
      api<DayView>(`/logistics/routes/${route!.id}/stops/${v.stopId}`, {
        method: "PATCH",
        body: { to_route_id: v.toRouteId, position: v.position },
      }),
    onSuccess: onOk,
    onError: (e) => onErr(e),
  });

  const remove = useMutation({
    mutationFn: (stopId: string) =>
      api<DayView>(`/logistics/routes/${route!.id}/stops/${stopId}`, { method: "DELETE" }),
    onSuccess: onOk,
    onError: (e) => onErr(e),
  });

  const assignPool = useMutation({
    mutationFn: (c: Candidate) =>
      api<DayView>(`/logistics/routes/${route!.id}/stops`, {
        body: { reservation_id: c.reservation_id, stop_kind: c.stop_kind },
      }),
    onSuccess: onOk,
    onError: (e) => onErr(e),
  });

  const busy =
    auto.isPending ||
    create.isPending ||
    setVehicle.isPending ||
    renameRoute.isPending ||
    move.isPending ||
    remove.isPending ||
    assignPool.isPending;
  const otherRoutes = routes.filter((r) => r.id !== route?.id);

  const copyWhatsapp = async () => {
    if (!route) return;
    const ok = await copyText(route.whatsapp_text);
    setNotice(
      ok
        ? "Texto del recorrido copiado. Pegalo solo en el chat del conductor."
        : "No se pudo copiar automáticamente; el navegador bloqueó el portapapeles.",
    );
  };

  const pickDay = (value: string) => {
    setDate(value);
    setRouteId("");
    setNotice(null);
    setPicoBlock(null);
  };

  return (
    <AppShell
      title="Rutas"
      subtitle={`${locationName ? `Sede ${locationName} · ` : ""}asignar paradas a vehículo / recorrido`}
    >
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="block text-sm font-medium">
          Fecha
          <input
            type="date"
            className="mt-1 block rounded-lg border bg-background px-3 py-2 text-sm"
            value={date}
            onChange={(e) => pickDay(e.target.value)}
          />
        </label>
        <label className="block text-sm font-medium">
          Sede
          <select
            className="mt-1 block rounded-lg border bg-background px-3 py-2 text-sm"
            value={activeLocation}
            onChange={(e) => {
              setLocationId(e.target.value);
              setRouteId("");
            }}
          >
            {locs.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
        <Button
          type="button"
          variant="outline"
          onClick={() => auto.mutate()}
          disabled={busy || !activeLocation}
        >
          Revisar hotel
        </Button>
        <Button
          type="button"
          onClick={() => setNewRoute({ name: "", vehicleId: "" })}
          disabled={busy || !activeLocation}
        >
          + Recorrido
        </Button>
        <a href="#flota" className="py-2 text-sm font-medium underline">
          Flota
        </a>
      </div>

      {day.data?.pico_day?.length ? (
        <div
          role="status"
          className="mb-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900"
        >
          <strong>Pico y placa · particulares:</strong>{" "}
          {day.data.pico_day.map((p, i) => (
            <span key={p.ciudad}>
              {i ? " " : ""}
              {picoBannerLine(p, isToday)}
            </span>
          ))}
        </div>
      ) : null}

      {newRoute ? (
        <form
          className="mb-4 flex flex-wrap items-end gap-3 rounded-xl border p-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (newRoute.name.trim()) create.mutate({ ...newRoute, override: false });
          }}
        >
          <label className="block text-sm font-medium">
            Nombre del recorrido
            <input
              className="mt-1 block w-60 rounded-lg border bg-background px-3 py-2 text-sm"
              value={newRoute.name}
              maxLength={80}
              placeholder="Ej. Norte Chía"
              onChange={(e) => setNewRoute({ ...newRoute, name: e.target.value })}
              required
            />
          </label>
          <label className="block text-sm font-medium">
            Vehículo (opcional)
            <select
              className="mt-1 block rounded-lg border bg-background px-3 py-2 text-sm"
              value={newRoute.vehicleId}
              onChange={(e) => setNewRoute({ ...newRoute, vehicleId: e.target.value })}
            >
              <option value="">Sin vehículo</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {vehicleOption(v)}
                </option>
              ))}
            </select>
          </label>
          <Button type="submit" disabled={busy || !newRoute.name.trim()}>
            Crear recorrido
          </Button>
          <Button type="button" variant="outline" onClick={() => setNewRoute(null)}>
            Cancelar
          </Button>
        </form>
      ) : null}

      <div role="status" aria-live="polite" className="mb-3 min-h-5 text-sm">
        {error ? <span className="text-destructive">{error}</span> : notice}
      </div>

      {picoBlock ? (
        <div role="alert" className="mb-3 rounded-lg border border-amber-500 px-3 py-2 text-sm">
          <p className="font-medium">No se asignó: {picoBlock.message}</p>
          {isAdmin ? (
            <Button type="button" variant="outline" className="mt-2" onClick={picoBlock.retry}>
              Asignar igual (admin)
            </Button>
          ) : (
            <p className="text-xs text-muted-foreground">
              Elegí otro vehículo o pedile a un admin que lo autorice.
            </p>
          )}
        </div>
      ) : null}

      {day.isLoading ? <p className="text-sm text-muted-foreground">Cargando…</p> : null}
      {day.isError ? (
        <p className="text-sm text-destructive">No se pudieron cargar los recorridos.</p>
      ) : null}

      {day.data && !routes.length ? (
        <Empty message="No hay recorridos para este día. Usá «Revisar hotel» para proponerlos o «+ Recorrido»." />
      ) : null}

      {route ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(14rem,17rem)_minmax(0,1fr)]">
          <section className="card-soft overflow-hidden" aria-label="Recorridos">
            <h2 className="border-b px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Recorridos
            </h2>
            <ul>
              {routes.map((r) => {
                const tag = r.pico ? picoTag(r.pico) : null;
                return (
                  <li key={r.id} className="border-b last:border-b-0">
                    <button
                      type="button"
                      aria-pressed={r.id === route.id}
                      onClick={() => {
                        setRouteId(r.id);
                        setRename(null);
                        setPicoBlock(null);
                      }}
                      className={`block w-full px-3 py-2 text-left hover:bg-muted/40 ${
                        r.id === route.id ? "bg-primary/10" : ""
                      }`}
                    >
                      <span className="block text-sm font-bold">{r.name}</span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {routeMetaLine(r)}{" "}
                        {tag && r.pico?.status === "restricted" ? (
                          <span
                            className={`rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${TAG_TONE[tag.tone]}`}
                          >
                            {tag.label}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="card-soft p-4" aria-labelledby="ruta-titulo">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="ruta-titulo" className="text-base font-semibold">
                Paradas · {route.name}
              </h2>
              {rename === null ? (
                <button
                  type="button"
                  className="rounded border px-2 py-0.5 text-xs"
                  onClick={() => setRename(route.name)}
                >
                  Renombrar
                </button>
              ) : (
                <form
                  className="flex items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (rename.trim()) renameRoute.mutate(rename.trim());
                  }}
                >
                  <label className="sr-only" htmlFor="rename-ruta">
                    Nuevo nombre del recorrido
                  </label>
                  <input
                    id="rename-ruta"
                    className="rounded border bg-background px-2 py-1 text-sm"
                    value={rename}
                    maxLength={80}
                    onChange={(e) => setRename(e.target.value)}
                  />
                  <Button type="submit" disabled={busy || !rename.trim()}>
                    Guardar
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setRename(null)}>
                    Cancelar
                  </Button>
                </form>
              )}
            </div>

            <div className="my-2 flex flex-wrap items-center gap-2 text-sm">
              <span>
                Vehículo:{" "}
                <strong>{route.vehicle ? vehicleSummary(route.vehicle) : "sin asignar"}</strong>
                {route.vehicle?.driver_name ? ` · Conductor ${route.vehicle.driver_name}` : ""}
                {route.vehicle ? ` · ${tipoLabel(route.vehicle.tipo)}` : ""}
              </span>
              {route.pico && route.pico.status !== "not_applicable" ? (
                <span
                  className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${TAG_TONE[picoTag(route.pico).tone]}`}
                  title={route.pico.message}
                >
                  {route.pico.status === "restricted"
                    ? "Pico y placa ese día"
                    : `Pico: ${picoTag(route.pico).label}`}
                </span>
              ) : null}
              {route.over_capacity ? (
                <span className="rounded-full border border-amber-500 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                  Supera el cupo ({route.vehicle?.cupo_mascotas})
                </span>
              ) : null}
              <label className="text-xs">
                <span className="sr-only">Cambiar vehículo de {route.name}</span>
                <select
                  className="rounded border bg-background px-2 py-1 text-xs"
                  value={route.vehicle_id ?? ""}
                  disabled={busy}
                  onChange={(e) =>
                    setVehicle.mutate({ vehicleId: e.target.value, override: false })
                  }
                >
                  <option value="">Sin vehículo</option>
                  {route.vehicle && !vehicles.some((v) => v.id === route.vehicle_id) ? (
                    <option value={route.vehicle.id}>
                      {vehicleSummary(route.vehicle)} (inactivo)
                    </option>
                  ) : null}
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {vehicleOption(v)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p className="mb-3 text-xs text-muted-foreground">
              Origen: {route.origin_label || "—"} · orden manual (no optimizado)
            </p>

            {route.stops.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs uppercase text-muted-foreground">
                    <tr>
                      <th scope="col" className="py-1 pr-2">
                        #
                      </th>
                      <th scope="col" className="py-1 pr-2">
                        Mascota
                      </th>
                      <th scope="col" className="py-1 pr-2">
                        Tipo
                      </th>
                      <th scope="col" className="py-1 pr-2">
                        Dirección
                      </th>
                      <th scope="col" className="py-1">
                        Acciones
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {route.stops.map((s, i) => {
                      const up = stepPosition(i, route.stops.length, "up");
                      const down = stepPosition(i, route.stops.length, "down");
                      return (
                        <tr key={s.id}>
                          <td className="py-2 pr-2">{i + 1}</td>
                          <td className="py-2 pr-2 font-medium">{s.pet_name}</td>
                          <td className="py-2 pr-2">{KIND_LABEL[s.stop_kind]}</td>
                          <td className="break-words py-2 pr-2 text-xs text-muted-foreground">
                            {[s.owner_display, s.address_text || "(sin dirección)"]
                              .filter(Boolean)
                              .join(" · ")}
                          </td>
                          <td className="py-2">
                            <div className="flex flex-wrap items-center gap-1">
                              <button
                                type="button"
                                className="h-8 w-8 rounded-md border disabled:opacity-40"
                                aria-label={`Subir ${s.pet_name}`}
                                disabled={busy || up === null}
                                onClick={() =>
                                  up !== null && move.mutate({ stopId: s.id, position: up })
                                }
                              >
                                ↑
                              </button>
                              <button
                                type="button"
                                className="h-8 w-8 rounded-md border disabled:opacity-40"
                                aria-label={`Bajar ${s.pet_name}`}
                                disabled={busy || down === null}
                                onClick={() =>
                                  down !== null && move.mutate({ stopId: s.id, position: down })
                                }
                              >
                                ↓
                              </button>
                              {otherRoutes.length ? (
                                <label>
                                  <span className="sr-only">
                                    Asignar {s.pet_name} a otro recorrido o vehículo
                                  </span>
                                  <select
                                    className="h-8 rounded border bg-background px-2 text-xs"
                                    value=""
                                    disabled={busy}
                                    onChange={(e) =>
                                      e.target.value &&
                                      move.mutate({
                                        stopId: s.id,
                                        toRouteId: e.target.value,
                                        position: 0,
                                      })
                                    }
                                  >
                                    <option value="">Asignar a…</option>
                                    {otherRoutes.map((r) => (
                                      <option key={r.id} value={r.id}>
                                        {assignTargetLabel(r)}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                              ) : null}
                              <button
                                type="button"
                                className="h-8 rounded-md border px-2 text-xs disabled:opacity-40"
                                disabled={busy}
                                onClick={() => remove.mutate(s.id)}
                              >
                                Quitar<span className="sr-only"> {s.pet_name} del recorrido</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty message="Recorrido sin paradas." />
            )}

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button type="button" onClick={copyWhatsapp} disabled={!route.stops.length}>
                Copiar WhatsApp
              </Button>
              {isSafeMapsUrl(route.maps.url) ? (
                <Button asChild variant="outline">
                  <a href={route.maps.url} target="_blank" rel="noopener noreferrer">
                    Abrir Maps
                  </a>
                </Button>
              ) : (
                <Button type="button" variant="outline" disabled>
                  Abrir Maps
                </Button>
              )}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              El texto incluye nombres y direcciones de clientes: pegalo solo en el chat del
              conductor.
            </p>
            {route.maps.warnings.length ? (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-amber-700">
                {route.maps.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            ) : null}

            <div className="mt-5">
              <h3 id="sin-asignar" className="text-sm font-semibold">
                Sin asignar ({pool.length})
              </h3>
              {pool.length ? (
                <table className="mt-1 w-full text-left text-sm" aria-labelledby="sin-asignar">
                  <thead className="text-xs uppercase text-muted-foreground">
                    <tr>
                      <th scope="col" className="py-1 pr-2">
                        Mascota
                      </th>
                      <th scope="col" className="py-1 pr-2">
                        Tipo
                      </th>
                      <th scope="col" className="py-1 pr-2">
                        Dirección
                      </th>
                      <th scope="col" className="py-1">
                        <span className="sr-only">Asignar</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {pool.map((c) => (
                      <tr key={`${c.reservation_id}-${c.stop_kind}`}>
                        <td className="py-2 pr-2 font-medium">{c.pet_name}</td>
                        <td className="py-2 pr-2">{KIND_LABEL[c.stop_kind]}</td>
                        <td className="break-words py-2 pr-2 text-xs text-muted-foreground">
                          {c.address_text || "(sin dirección)"}
                        </td>
                        <td className="py-2">
                          <button
                            type="button"
                            className="rounded-md border px-2 py-1 text-xs disabled:opacity-40"
                            disabled={busy}
                            onClick={() => assignPool.mutate(c)}
                          >
                            Asignar a {route.name}…<span className="sr-only"> ({c.pet_name})</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="mt-1 text-xs text-muted-foreground">Nada pendiente.</p>
              )}
            </div>
          </section>
        </div>
      ) : null}

      <RutasFlota
        date={date}
        isAdmin={isAdmin}
        onChanged={() => void qc.invalidateQueries({ queryKey: ["hotel-rutas"] })}
      />
    </AppShell>
  );
}
