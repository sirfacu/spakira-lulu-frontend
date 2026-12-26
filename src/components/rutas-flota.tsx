import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api";
import { isValidPlate, normalizePlate, picoTag, tipoLabel, type Pico } from "@/lib/hotel-rutas";
import { Button } from "@/components/ui/button";

export type FleetDriver = { id: string; full_name: string; activo: boolean };
export type FleetVehicle = {
  id: string;
  driver_id: string;
  driver_name?: string | null;
  marca: string;
  modelo: string;
  placa: string;
  tipo: "particular" | "publico";
  ciudad_operacion: string;
  cupo_mascotas?: number | null;
  activo: boolean;
  pico: Pico;
};
type Fleet = { drivers: FleetDriver[]; vehicles: FleetVehicle[] };

type VehicleForm = {
  id?: string;
  driver_id: string;
  marca: string;
  modelo: string;
  placa: string;
  tipo: "particular" | "publico";
  ciudad_operacion: string;
  cupo: string;
};

const EMPTY_VEHICLE: VehicleForm = {
  driver_id: "",
  marca: "",
  modelo: "",
  placa: "",
  tipo: "particular",
  ciudad_operacion: "Chía",
  cupo: "",
};

const TAG_TONE = {
  warn: "border-amber-500 text-amber-800",
  ok: "border-emerald-600 text-emerald-800",
  muted: "text-muted-foreground",
} as const;

const inputCls = "mt-1 block w-full rounded-lg border bg-background px-3 py-2 text-sm";

/** Subvista Flota (mock A): conductores 1..N vehículos + pico y placa del día elegido. */
export function RutasFlota({
  date,
  isAdmin,
  onChanged,
}: {
  date: string;
  isAdmin: boolean;
  onChanged: () => void;
}) {
  const qc = useQueryClient();
  const key = ["rutas-flota", date] as const;
  const fleet = useQuery({
    queryKey: key,
    queryFn: () => api<Fleet>(`/logistics/fleet?service_date=${encodeURIComponent(date)}`),
  });
  const [driverName, setDriverName] = useState<string | null>(null);
  const [vehicle, setVehicle] = useState<VehicleForm | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const drivers = fleet.data?.drivers ?? [];
  const vehicles = fleet.data?.vehicles ?? [];
  const activeDrivers = drivers.filter((d) => d.activo);

  const done = (text: string) => {
    setMessage(text);
    setDriverName(null);
    setVehicle(null);
    void qc.invalidateQueries({ queryKey: key });
    onChanged();
  };
  const fail = (e: unknown) =>
    setMessage(e instanceof ApiError || e instanceof Error ? e.message : "No se pudo guardar");

  const addDriver = useMutation({
    mutationFn: (full_name: string) => api("/logistics/drivers", { body: { full_name } }),
    onSuccess: () => done("Conductor agregado."),
    onError: fail,
  });
  const toggleDriver = useMutation({
    mutationFn: (d: FleetDriver) =>
      api(`/logistics/drivers/${d.id}`, { method: "PATCH", body: { activo: !d.activo } }),
    onSuccess: () => done("Conductor actualizado."),
    onError: fail,
  });
  const saveVehicle = useMutation({
    mutationFn: (f: VehicleForm) => {
      const body = {
        driver_id: f.driver_id,
        marca: f.marca,
        modelo: f.modelo,
        placa: f.placa,
        tipo: f.tipo,
        ciudad_operacion: f.ciudad_operacion,
        cupo_mascotas: f.cupo.trim() ? Number(f.cupo) : null,
      };
      return f.id
        ? api(`/logistics/vehicles/${f.id}`, { method: "PATCH", body })
        : api("/logistics/vehicles", { body });
    },
    onSuccess: () => done("Vehículo guardado."),
    onError: fail,
  });
  const toggleVehicle = useMutation({
    mutationFn: (v: FleetVehicle) =>
      api(`/logistics/vehicles/${v.id}`, { method: "PATCH", body: { activo: !v.activo } }),
    onSuccess: () => done("Vehículo actualizado."),
    onError: fail,
  });

  const busy =
    addDriver.isPending ||
    toggleDriver.isPending ||
    saveVehicle.isPending ||
    toggleVehicle.isPending;
  const cupoOk = !vehicle?.cupo.trim() || /^\d{1,3}$/.test(vehicle.cupo.trim());
  const vehicleValid =
    !!vehicle &&
    !!vehicle.driver_id &&
    !!vehicle.marca.trim() &&
    !!vehicle.modelo.trim() &&
    !!vehicle.ciudad_operacion.trim() &&
    isValidPlate(vehicle.placa) &&
    cupoOk;

  return (
    <section id="flota" className="mt-8" aria-labelledby="flota-titulo">
      <h2 id="flota-titulo" className="text-base font-semibold">
        Flota
      </h2>
      <p className="mb-2 text-xs text-muted-foreground">
        Un conductor → uno o más vehículos. «Pico hoy» se calcula en el servidor para la fecha
        elegida arriba.{isAdmin ? "" : " Solo un admin edita la flota."}
      </p>
      <div role="status" aria-live="polite" className="mb-2 min-h-5 text-sm">
        {message}
      </div>
      {fleet.isError ? (
        <p className="text-sm text-destructive">No se pudo cargar la flota.</p>
      ) : null}

      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-left text-sm">
          <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
            <tr>
              <th scope="col" className="px-3 py-2">
                Conductor
              </th>
              <th scope="col" className="px-3 py-2">
                Vehículo
              </th>
              <th scope="col" className="px-3 py-2">
                Placa
              </th>
              <th scope="col" className="px-3 py-2">
                Tipo
              </th>
              <th scope="col" className="px-3 py-2">
                Ciudad
              </th>
              <th scope="col" className="px-3 py-2">
                Cupo
              </th>
              <th scope="col" className="px-3 py-2">
                Pico en la fecha
              </th>
              {isAdmin ? (
                <th scope="col" className="px-3 py-2">
                  Acciones
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody className="divide-y">
            {vehicles.map((v) => {
              const tag = picoTag(v.pico);
              return (
                <tr key={v.id} className={v.activo ? "" : "opacity-60"}>
                  <td className="px-3 py-2">{v.driver_name}</td>
                  <td className="px-3 py-2">
                    {v.marca} {v.modelo}
                    {v.activo ? "" : " (inactivo)"}
                  </td>
                  <td className="px-3 py-2 font-mono">{v.placa}</td>
                  <td className="px-3 py-2">{tipoLabel(v.tipo)}</td>
                  <td className="px-3 py-2">{v.ciudad_operacion}</td>
                  <td className="px-3 py-2">{v.cupo_mascotas ?? "—"}</td>
                  <td className="px-3 py-2">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${TAG_TONE[tag.tone]}`}
                      title={v.pico.message}
                    >
                      {v.pico.status === "restricted" ? "restringido" : tag.label}
                    </span>
                  </td>
                  {isAdmin ? (
                    <td className="px-3 py-2">
                      <div className="flex gap-1">
                        <button
                          type="button"
                          className="rounded border px-2 py-1 text-xs"
                          onClick={() =>
                            setVehicle({
                              id: v.id,
                              driver_id: v.driver_id,
                              marca: v.marca,
                              modelo: v.modelo,
                              placa: v.placa,
                              tipo: v.tipo,
                              ciudad_operacion: v.ciudad_operacion,
                              cupo: v.cupo_mascotas ? String(v.cupo_mascotas) : "",
                            })
                          }
                        >
                          Editar<span className="sr-only"> {v.placa}</span>
                        </button>
                        <button
                          type="button"
                          className="rounded border px-2 py-1 text-xs"
                          disabled={busy}
                          onClick={() => toggleVehicle.mutate(v)}
                        >
                          {v.activo ? "Desactivar" : "Activar"}
                          <span className="sr-only"> {v.placa}</span>
                        </button>
                      </div>
                    </td>
                  ) : null}
                </tr>
              );
            })}
            {!vehicles.length && fleet.data ? (
              <tr>
                <td
                  colSpan={isAdmin ? 8 : 7}
                  className="px-3 py-6 text-center text-muted-foreground"
                >
                  Sin vehículos todavía.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {drivers.length ? (
        <p className="mt-2 text-xs text-muted-foreground">
          Conductores:{" "}
          {drivers.map((d, i) => (
            <span key={d.id}>
              {i ? " · " : ""}
              {d.full_name}
              {d.activo ? "" : " (inactivo)"}
              {isAdmin ? (
                <button
                  type="button"
                  className="ml-1 underline"
                  disabled={busy}
                  onClick={() => toggleDriver.mutate(d)}
                >
                  {d.activo ? "desactivar" : "activar"}
                </button>
              ) : null}
            </span>
          ))}
        </p>
      ) : null}

      {isAdmin ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => setDriverName("")}>
            + Conductor
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={!activeDrivers.length}
            title={activeDrivers.length ? undefined : "Primero agregá un conductor"}
            onClick={() => setVehicle({ ...EMPTY_VEHICLE, driver_id: activeDrivers[0]?.id ?? "" })}
          >
            + Vehículo
          </Button>
        </div>
      ) : null}

      {isAdmin && driverName !== null ? (
        <form
          className="mt-3 flex flex-wrap items-end gap-2 rounded-xl border p-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (driverName.trim()) addDriver.mutate(driverName.trim());
          }}
        >
          <label className="block flex-1 text-sm font-medium">
            Nombre del conductor
            <input
              className={inputCls}
              value={driverName}
              maxLength={120}
              onChange={(e) => setDriverName(e.target.value)}
              required
            />
          </label>
          <Button type="submit" disabled={busy || !driverName.trim()}>
            Guardar conductor
          </Button>
          <Button type="button" variant="outline" onClick={() => setDriverName(null)}>
            Cancelar
          </Button>
        </form>
      ) : null}

      {isAdmin && vehicle ? (
        <form
          className="mt-3 grid gap-3 rounded-xl border p-3 sm:grid-cols-2 lg:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (vehicleValid) saveVehicle.mutate(vehicle);
          }}
        >
          <label className="block text-sm font-medium">
            Conductor
            <select
              className={inputCls}
              value={vehicle.driver_id}
              onChange={(e) => setVehicle({ ...vehicle, driver_id: e.target.value })}
            >
              {drivers
                .filter((d) => d.activo || d.id === vehicle.driver_id)
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.full_name}
                  </option>
                ))}
            </select>
          </label>
          <label className="block text-sm font-medium">
            Marca
            <input
              className={inputCls}
              value={vehicle.marca}
              maxLength={60}
              onChange={(e) => setVehicle({ ...vehicle, marca: e.target.value })}
            />
          </label>
          <label className="block text-sm font-medium">
            Modelo
            <input
              className={inputCls}
              value={vehicle.modelo}
              maxLength={60}
              onChange={(e) => setVehicle({ ...vehicle, modelo: e.target.value })}
            />
          </label>
          <label className="block text-sm font-medium">
            Placa
            <input
              className={`${inputCls} font-mono uppercase`}
              value={vehicle.placa}
              maxLength={12}
              aria-invalid={!!vehicle.placa && !isValidPlate(vehicle.placa)}
              aria-describedby="placa-ayuda"
              onChange={(e) => setVehicle({ ...vehicle, placa: e.target.value })}
            />
            <span id="placa-ayuda" className="text-xs font-normal text-muted-foreground">
              5 a 7 letras/números. Se guarda como {normalizePlate(vehicle.placa) || "—"}.
            </span>
          </label>
          <label className="block text-sm font-medium">
            Tipo
            <select
              className={inputCls}
              value={vehicle.tipo}
              onChange={(e) =>
                setVehicle({ ...vehicle, tipo: e.target.value as VehicleForm["tipo"] })
              }
            >
              <option value="particular">Particular (aplica pico y placa)</option>
              <option value="publico">Público</option>
            </select>
          </label>
          <label className="block text-sm font-medium">
            Ciudad de operación
            <input
              className={inputCls}
              value={vehicle.ciudad_operacion}
              maxLength={80}
              onChange={(e) => setVehicle({ ...vehicle, ciudad_operacion: e.target.value })}
            />
          </label>
          <label className="block text-sm font-medium">
            Cupo de mascotas (opcional)
            <input
              className={inputCls}
              inputMode="numeric"
              value={vehicle.cupo}
              aria-invalid={!cupoOk}
              onChange={(e) => setVehicle({ ...vehicle, cupo: e.target.value })}
            />
          </label>
          <div className="flex items-end gap-2">
            <Button type="submit" disabled={busy || !vehicleValid}>
              {vehicle.id ? "Guardar cambios" : "Guardar vehículo"}
            </Button>
            <Button type="button" variant="outline" onClick={() => setVehicle(null)}>
              Cancelar
            </Button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
