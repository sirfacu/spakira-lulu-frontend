import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { getLocations } from "@/lib/spa-queries";
import { AppShell } from "@/components/app-shell";
import { Empty } from "@/components/ui-kit";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type HotelSpace = {
  id: string;
  name: string;
  space_class: string;
  capacity: number;
  night_price: number;
  is_active?: boolean;
};

type NamePattern = "sequential" | "hundreds" | "custom";

const PATTERN_OPTIONS: { id: NamePattern; title: string; hint: string }[] = [
  { id: "sequential", title: "1, 2, 3…", hint: "Numeración correlativa desde 1." },
  { id: "hundreds", title: "100, 101, 102…", hint: "Empieza en 100." },
  { id: "custom", title: "Personalizado", hint: "Definís el nombre de cada habitación." },
];

export function HotelHabitaciones() {
  const qc = useQueryClient();
  const [locationId, setLocationId] = useState("");
  const [configOpen, setConfigOpen] = useState(false);
  const [quantity, setQuantity] = useState("4");
  const [pattern, setPattern] = useState<NamePattern>("sequential");
  const [customCodes, setCustomCodes] = useState<string[]>(["", "", "", ""]);
  const [autoNumber, setAutoNumber] = useState(true);
  const [namePrefix, setNamePrefix] = useState("nidito");
  const [defaultCapacity, setDefaultCapacity] = useState("1");
  const [showOneOff, setShowOneOff] = useState(false);
  const [newName, setNewName] = useState("");
  const [capacity, setCapacity] = useState("1");

  const locations = useQuery({ queryKey: ["locations"], queryFn: getLocations });
  const locs = locations.data?.items ?? [];
  const activeLocation = locationId || locs.find((l) => l.is_primary)?.id || locs[0]?.id || "";

  useEffect(() => {
    const n = Math.max(1, Math.min(200, Number(quantity) || 1));
    setCustomCodes((prev) => {
      const next = [...prev];
      while (next.length < n) next.push("");
      return next.slice(0, n);
    });
  }, [quantity]);

  const spacesQ = useQuery({
    queryKey: ["hotel-spaces", activeLocation],
    enabled: !!activeLocation,
    queryFn: async () => {
      const q = new URLSearchParams();
      if (activeLocation) q.set("location_id", activeLocation);
      return api<{ items: HotelSpace[] }>(`/hotel/spaces?${q}`);
    },
  });
  const spaces = spacesQ.data?.items ?? [];

  const configureSpaces = useMutation({
    mutationFn: async () => {
      const qty = Math.max(1, Math.min(200, Number(quantity) || 1));
      const cap = Math.max(1, Math.min(50, Number(defaultCapacity) || 1));
      return api<{ ok: boolean; created: number; reactivated: number; kept_busy: number }>(
        "/hotel/spaces/configure",
        {
          method: "POST",
          body: {
            location_id: activeLocation || null,
            quantity: qty,
            pattern,
            custom_codes:
              pattern === "custom" && !autoNumber
                ? customCodes.map((c) => c.trim())
                : undefined,
            name_prefix: pattern === "custom" && autoNumber ? namePrefix.trim() : undefined,
            auto_number: pattern === "custom" ? autoNumber : false,
            capacity: cap,
          },
        },
      );
    },
    onSuccess: async (data) => {
      await qc.invalidateQueries({ queryKey: ["hotel-spaces"] });
      await qc.invalidateQueries({ queryKey: ["hotel-occupancy"] });
      setConfigOpen(false);
      const bits = [
        data.created ? `${data.created} nueva${data.created === 1 ? "" : "s"}` : null,
        data.reactivated
          ? `${data.reactivated} reactivada${data.reactivated === 1 ? "" : "s"}`
          : null,
        data.kept_busy
          ? `${data.kept_busy} ocupada${data.kept_busy === 1 ? "" : "s"} sin tocar`
          : null,
      ].filter(Boolean);
      toast.success(bits.length ? `Habitaciones: ${bits.join(" · ")}` : "Habitaciones actualizadas");
    },
    onError: (e) => {
      toast.error(e instanceof Error ? e.message : "No se pudo configurar");
    },
  });

  const createSpace = useMutation({
    mutationFn: async () => {
      const name = newName.trim();
      if (!name) throw new Error("Nombre obligatorio");
      const cap = Math.max(1, Number(capacity) || 1);
      return api("/hotel/spaces", {
        method: "POST",
        body: {
          name,
          location_id: activeLocation || null,
          space_class: cap > 1 ? "shared" : "individual",
          capacity: cap,
          night_price: 0,
        },
      });
    },
    onSuccess: async () => {
      setNewName("");
      setCapacity("1");
      await qc.invalidateQueries({ queryKey: ["hotel-spaces"] });
      await qc.invalidateQueries({ queryKey: ["hotel-occupancy"] });
      toast.success("Habitación agregada");
    },
    onError: (e) => {
      toast.error(e instanceof Error ? e.message : "No se pudo crear");
    },
  });

  return (
    <AppShell title="Habitaciones" subtitle="Hotel · configuración por sede">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <label className="text-sm text-muted-foreground" htmlFor="hab-sede">
          Sede
        </label>
        <select
          id="hab-sede"
          className="rounded-lg border bg-background px-2 py-1.5 text-sm"
          value={activeLocation}
          onChange={(e) => setLocationId(e.target.value)}
        >
          {locs.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
        <Button
          type="button"
          className="ml-auto rounded-xl"
          disabled={!activeLocation}
          onClick={() => {
            setQuantity(String(Math.max(spaces.length || 4, 1)));
            setConfigOpen(true);
          }}
        >
          Configurar habitaciones
        </Button>
      </div>

      {spacesQ.isLoading ? (
        <p className="text-sm text-muted-foreground">Cargando…</p>
      ) : !spaces.length ? (
        <Empty message="Todavía no hay habitaciones en esta sede. Usá «Configurar habitaciones»." />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {spaces.map((s) => (
            <li key={s.id} className="rounded-2xl border border-border/70 bg-card p-4 shadow-soft">
              <p className="font-semibold text-foreground">{s.name}</p>
              <p className="text-sm text-muted-foreground">
                {s.space_class === "shared" ? "Compartida" : "Individual"} · hasta {s.capacity}{" "}
                mascota{s.capacity === 1 ? "" : "s"}
              </p>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-6">
        <button
          type="button"
          className="text-sm font-medium text-primary underline underline-offset-2"
          onClick={() => setShowOneOff((v) => !v)}
        >
          {showOneOff ? "Ocultar alta suelta" : "Agregar una habitación suelta"}
        </button>
        {showOneOff ? (
          <form
            className="mt-3 flex flex-wrap items-end gap-2 rounded-2xl border bg-card p-4 shadow-soft"
            onSubmit={(e) => {
              e.preventDefault();
              createSpace.mutate();
            }}
          >
            <div className="min-w-[12rem] flex-1">
              <label className="mb-1 block text-xs font-medium text-muted-foreground" htmlFor="hab-name">
                Nombre
              </label>
              <input
                id="hab-name"
                className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Sala colegio"
                maxLength={80}
              />
            </div>
            <div className="w-28">
              <label className="mb-1 block text-xs font-medium text-muted-foreground" htmlFor="hab-cap">
                Hasta N mascotas
              </label>
              <input
                id="hab-cap"
                type="number"
                min={1}
                max={50}
                className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
              />
            </div>
            <Button type="submit" className="rounded-xl" disabled={createSpace.isPending || !newName.trim()}>
              {createSpace.isPending ? "Guardando…" : "Agregar"}
            </Button>
          </form>
        ) : null}
      </div>

      <Dialog open={configOpen} onOpenChange={setConfigOpen}>
        <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle className="font-display text-xl text-primary">
              Configurar habitaciones
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Indicá cuántas habitaciones tiene la sede y cómo se numeran. Las que tengan reserva o
            estadía activa no se tocan; el resto se ajusta al cupo.
          </p>
          <label className="mt-4 block text-sm font-medium" htmlFor="hotel-space-qty">
            Cantidad
            <input
              id="hotel-space-qty"
              type="number"
              min={1}
              max={200}
              className="mt-1 w-full rounded-xl border bg-background px-3 py-2 text-sm"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </label>
          <label className="mt-3 block text-sm font-medium" htmlFor="hotel-space-def-cap">
            Cupo por habitación nueva
            <input
              id="hotel-space-def-cap"
              type="number"
              min={1}
              max={50}
              className="mt-1 w-full rounded-xl border bg-background px-3 py-2 text-sm"
              value={defaultCapacity}
              onChange={(e) => setDefaultCapacity(e.target.value)}
            />
            <span className="mt-1 block text-xs font-normal text-muted-foreground">
              1 = individual · mayor = compartida (p. ej. colegio).
            </span>
          </label>
          <fieldset className="mt-4 space-y-2">
            <legend className="text-sm font-medium">Patrón de numeración</legend>
            {PATTERN_OPTIONS.map((opt) => (
              <label
                key={opt.id}
                className={cn(
                  "flex cursor-pointer gap-3 rounded-xl border px-3 py-2 text-sm",
                  pattern === opt.id
                    ? "border-primary/40 bg-primary/5"
                    : "border-border",
                )}
              >
                <input
                  type="radio"
                  name="hotel-space-pattern"
                  checked={pattern === opt.id}
                  onChange={() => setPattern(opt.id)}
                />
                <span>
                  <span className="font-medium text-foreground">{opt.title}</span>
                  <span className="block text-muted-foreground">{opt.hint}</span>
                </span>
              </label>
            ))}
          </fieldset>
          {pattern === "custom" ? (
            <div className="mt-4 space-y-3">
              <label className="flex cursor-pointer items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={autoNumber}
                  onChange={(e) => setAutoNumber(e.target.checked)}
                />
                <span>
                  <span className="font-medium">Agregar numeración al final</span>
                  <span className="block text-xs text-muted-foreground">
                    Ej. nidito → nidito01, nidito02… según la cantidad.
                  </span>
                </span>
              </label>
              {autoNumber ? (
                <label className="block text-sm font-medium" htmlFor="hotel-name-prefix">
                  Texto base
                  <input
                    id="hotel-name-prefix"
                    className="mt-1 w-full rounded-xl border bg-background px-3 py-2 text-sm"
                    value={namePrefix}
                    onChange={(e) => setNamePrefix(e.target.value)}
                    placeholder="nidito"
                    maxLength={60}
                  />
                  <span className="mt-1 block text-xs font-normal text-muted-foreground">
                    Vista previa:{" "}
                    {namePrefix.trim()
                      ? `${namePrefix.trim()}${String(1).padStart(Math.max(2, String(Math.max(1, Number(quantity) || 1)).length), "0")}`
                      : "—"}
                    {Number(quantity) > 1
                      ? ` … ${namePrefix.trim()}${String(Math.max(1, Number(quantity) || 1)).padStart(Math.max(2, String(Math.max(1, Number(quantity) || 1)).length), "0")}`
                      : ""}
                  </span>
                </label>
              ) : (
                <div className="max-h-56 space-y-2 overflow-y-auto">
                  {customCodes.map((code, idx) => (
                    <label key={idx} className="block text-xs text-muted-foreground">
                      Habitación {idx + 1}
                      <input
                        className="mt-0.5 w-full rounded-xl border bg-background px-2 py-1.5 text-sm text-foreground"
                        value={code}
                        placeholder="Ej. Suite 1, Sala colegio…"
                        maxLength={80}
                        onChange={(e) => {
                          const next = [...customCodes];
                          next[idx] = e.target.value;
                          setCustomCodes(next);
                        }}
                      />
                    </label>
                  ))}
                </div>
              )}
            </div>
          ) : null}
          <div className="mt-5 flex justify-end gap-2">
            <Button type="button" variant="ghost" className="rounded-xl" onClick={() => setConfigOpen(false)}>
              Cancelar
            </Button>
            <Button
              type="button"
              className="rounded-xl"
              disabled={configureSpaces.isPending}
              onClick={() => configureSpaces.mutate()}
            >
              {configureSpaces.isPending ? "Guardando…" : "Aplicar"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
