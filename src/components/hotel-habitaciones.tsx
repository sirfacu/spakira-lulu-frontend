import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { getLocations } from "@/lib/spa-queries";
import { AppShell } from "@/components/app-shell";
import { Empty } from "@/components/ui-kit";
import { Button } from "@/components/ui/button";

type HotelSpace = {
  id: string;
  name: string;
  space_class: string;
  capacity: number;
  night_price: number;
  is_active?: boolean;
};

export function HotelHabitaciones() {
  const qc = useQueryClient();
  const [locationId, setLocationId] = useState("");
  const [newName, setNewName] = useState("");
  const [capacity, setCapacity] = useState("1");

  const locations = useQuery({ queryKey: ["locations"], queryFn: getLocations });
  const locs = locations.data?.items ?? [];
  const activeLocation = locationId || locs.find((l) => l.is_primary)?.id || locs[0]?.id || "";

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
      </div>

      <form
        className="mb-6 flex flex-wrap items-end gap-2 rounded-2xl border bg-card p-4 shadow-soft"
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
            placeholder="Habitación 1"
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
        {createSpace.isError ? (
          <p className="w-full text-sm text-destructive" role="alert">
            {(createSpace.error as Error).message || "No se pudo crear"}
          </p>
        ) : null}
      </form>

      {spacesQ.isLoading ? (
        <p className="text-sm text-muted-foreground">Cargando…</p>
      ) : !spaces.length ? (
        <Empty message="Todavía no hay habitaciones en esta sede." />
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
    </AppShell>
  );
}
