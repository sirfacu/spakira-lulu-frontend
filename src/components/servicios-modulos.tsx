import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, resolveMediaUrl } from "@/lib/api";
import { clientRequestStatus } from "@/lib/hotel-requests";
import { cop } from "@/lib/format";
import { getLocations } from "@/lib/spa-queries";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { VeterinaryHospTariffsPanel } from "@/components/veterinary-hospitalization";

type CatalogItem = {
  id: string;
  name: string;
  enabled?: boolean;
  price?: number | null;
  price_note?: string;
  image_url?: string | null;
};

type PlanItem = { id: string; name: string; price: number; kind: string };

type PendingItem = {
  id: string;
  kind: string;
  amount: number;
  starts_on?: string | null;
  starts_at?: string | null;
  confirmed?: boolean;
};

type CatalogPayload = {
  vaccines: CatalogItem[];
  exams: CatalogItem[];
  internacion: CatalogItem[];
  hotel: { noche_base: number; noche: number; colegio_dia: number } | null;
  plans: PlanItem[];
  cobro: { hotel_mode: string; hotel_percent: number | null } | null;
  pending: PendingItem[];
  modules: { hotel: boolean; veterinary: boolean };
};

const KIND_LABEL: Record<string, string> = {
  hotel_night: "Noche de hotel",
  colegio_day: "Día de colegio",
  hotel_plan: "Plan de hotel o colegio",
  vet_consult: "Consulta",
};

/** "Viernes, 25 de diciembre, 7:56 p. m." */
function pendingWhen(item: PendingItem): string {
  const day = { weekday: "long", day: "numeric", month: "long" } as const;
  const text = item.starts_at
    ? new Date(item.starts_at).toLocaleString("es-CO", {
        ...day,
        hour: "numeric",
        minute: "2-digit",
      })
    : new Date(`${(item.starts_on ?? "").slice(0, 10)}T12:00:00`).toLocaleDateString("es-CO", day);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function ServiciosModulos({
  tab,
  isAdmin,
  isCliente,
  petId,
  vetSection,
}: {
  tab: "spa" | "hotel" | "veterinary";
  isAdmin: boolean;
  isCliente: boolean;
  petId: string;
  vetSection?: "consultas" | "vacunas" | "examenes" | "cirugias" | "internacion";
}) {
  const qc = useQueryClient();
  const catalog = useQuery({
    queryKey: ["servicios-catalogo"],
    queryFn: () => api<CatalogPayload>("/servicios/catalogo"),
  });
  const [nightStart, setNightStart] = useState("");
  const [nightEnd, setNightEnd] = useState("");
  const [colegioDay, setColegioDay] = useState("");
  const data = catalog.data;

  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ["servicios-catalogo"] });
  };

  const request = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api("/servicios/solicitudes", { method: "POST", body }),
    onSuccess: async (_data, body) => {
      toast.success(
        body["kind"] === "hotel_plan"
          ? "Recibimos tu pedido. Acercate a recepción para revisarlo y pagarlo."
          : "Recibimos tu pedido. Te avisamos cuando recepción lo confirme.",
      );
      await refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const cancel = useMutation({
    mutationFn: (id: string) => api(`/servicios/solicitudes/${id}/cancelar`, { method: "POST", body: {} }),
    onSuccess: async () => {
      toast.success("Se canceló y el lugar se liberó.");
      await refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const cobro = useMutation({
    mutationFn: (body: { hotel_mode: string; hotel_percent?: number | null }) =>
      api("/servicios/cobro-modo", { method: "PUT", body }),
    onSuccess: async () => {
      toast.success("Modo de cobro guardado.");
      await refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const pending = data?.pending ?? [];
  const hotel = data?.hotel;

  if (catalog.isLoading) {
    return <p className="mt-6 text-sm text-muted-foreground">Cargando catálogo…</p>;
  }
  if (catalog.isError) {
    return (
      <p className="mt-6 text-sm text-destructive" role="alert">
        No se pudo cargar el catálogo de Servicios.
      </p>
    );
  }

  if (isAdmin && tab === "veterinary" && vetSection && vetSection !== "internacion") {
    return null;
  }

  return (
    <div className="mt-8 space-y-6">
      {isCliente && pending.length ? (
        <section className="card-soft p-5">
          <h2 className="font-display text-xl font-bold text-primary">Tus pedidos</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Recepción revisa cada pedido y te avisa. Esperá la confirmación antes de venir.
          </p>
          <ul className="mt-3 grid gap-2">
            {pending.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-secondary/60 px-4 py-3 text-sm"
              >
                <span className="min-w-0">
                  <span className="block font-semibold">{KIND_LABEL[item.kind] ?? item.kind}</span>
                  {item.starts_at || item.starts_on ? (
                    <span className="block text-muted-foreground">{pendingWhen(item)}</span>
                  ) : null}
                  <span className="block">{cop(item.amount)}</span>
                  <span className="block font-medium text-primary">{clientRequestStatus(item)}</span>
                </span>
                {item.confirmed ? null : (
                  <Button type="button" variant="outline" onClick={() => cancel.mutate(item.id)}>
                    Cancelar
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {tab === "hotel" && hotel ? (
        <section className="card-soft p-5">
          <h2 className="font-display text-xl font-bold text-primary">Hotel y colegio</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Noche: {cop(hotel.noche)}
            {hotel.noche !== hotel.noche_base ? ` · base ${cop(hotel.noche_base)}` : ""}
          </p>
          <p className="text-sm text-muted-foreground">Colegio 1 día: {cop(hotel.colegio_dia)}</p>
          {isAdmin && data?.cobro ? (
            <form
              className="mt-4 grid gap-3 sm:grid-cols-2"
              onSubmit={(event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                cobro.mutate({
                  hotel_mode: String(form.get("hotel_mode") || "recepcion"),
                  hotel_percent: form.get("hotel_percent")
                    ? Number(form.get("hotel_percent"))
                    : null,
                });
              }}
            >
              <div>
                <Label htmlFor="hotel_mode">Cobro de la reserva</Label>
                <select
                  id="hotel_mode"
                  name="hotel_mode"
                  defaultValue={data.cobro.hotel_mode}
                  className="mt-1 h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
                >
                  <option value="recepcion">Cobrar después en Ventas</option>
                  <option value="adelantado">Pago adelantado completo</option>
                  <option value="porcentaje">Porcentaje para apartar el sitio</option>
                </select>
              </div>
              <div>
                <Label htmlFor="hotel_percent">Porcentaje</Label>
                <Input
                  id="hotel_percent"
                  name="hotel_percent"
                  className="mt-1 h-11 rounded-xl"
                  defaultValue={data.cobro.hotel_percent ?? ""}
                />
              </div>
              <Button type="submit" className="h-11 rounded-xl sm:col-span-2">
                Guardar modo de cobro
              </Button>
              <p className="text-xs text-muted-foreground sm:col-span-2">
                Este deploy el adelanto o el porcentaje también lo cobra recepción.
              </p>
            </form>
          ) : null}
          {isCliente ? (
            <div className="mt-4 grid gap-3">
              {!petId ? (
                <p className="text-sm text-muted-foreground">Elegí la mascota para reservar.</p>
              ) : null}
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <Label htmlFor="night-start">Entrada</Label>
                  <Input
                    id="night-start"
                    type="date"
                    className="mt-1 h-11 rounded-xl"
                    value={nightStart}
                    onChange={(e) => setNightStart(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="night-end">Hasta</Label>
                  <Input
                    id="night-end"
                    type="date"
                    className="mt-1 h-11 rounded-xl"
                    value={nightEnd}
                    onChange={(e) => setNightEnd(e.target.value)}
                  />
                </div>
              </div>
              <Button
                type="button"
                className="h-11 rounded-xl"
                disabled={!petId || !nightStart || !nightEnd || request.isPending}
                onClick={() =>
                  request.mutate({
                    kind: "hotel_night",
                    pet_id: petId,
                    starts_on: nightStart,
                    ends_on: nightEnd,
                  })
                }
              >
                Reservar noche
              </Button>
              <div>
                <Label htmlFor="colegio-day">Día de colegio</Label>
                <Input
                  id="colegio-day"
                  type="date"
                  className="mt-1 h-11 rounded-xl"
                  value={colegioDay}
                  onChange={(e) => setColegioDay(e.target.value)}
                />
              </div>
              <Button
                type="button"
                variant="outline"
                className="h-11 rounded-xl"
                disabled={!petId || !colegioDay || request.isPending}
                onClick={() =>
                  request.mutate({ kind: "colegio_day", pet_id: petId, starts_on: colegioDay })
                }
              >
                Reservar día
              </Button>
              {(data?.plans ?? []).map((plan) => (
                <div
                  key={plan.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border px-4 py-3"
                >
                  <span>
                    {plan.name} · {cop(plan.price)}
                  </span>
                  <Button
                    type="button"
                    className="h-11 rounded-xl"
                    disabled={!petId || request.isPending}
                    onClick={() =>
                      request.mutate({ kind: "hotel_plan", pet_id: petId, plan_product_id: plan.id })
                    }
                  >
                    Comprar plan
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <ul className="mt-3 grid gap-2">
              {(data?.plans ?? []).map((plan) => (
                <li key={plan.id} className="text-sm">
                  {plan.name} · {cop(plan.price)}
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {tab === "veterinary" ? (
        <>
          {!isAdmin ? (
            <CatalogRead
              title="Exámenes y laboratorio"
              items={(data?.exams ?? []).filter((item) => item.enabled !== false)}
              empty="No hay exámenes habilitados con precio."
              note="Estos estudios se solicitan durante la consulta veterinaria."
            />
          ) : null}
          {!isAdmin || vetSection === "internacion" || !vetSection ? (
            <>
              {!isAdmin ? (
                <CatalogRead
                  title="Internación"
                  items={data?.internacion ?? []}
                  empty="No hay tarifas de internación."
                  note="Tarifas de referencia. El ingreso se gestiona en Hospitalización."
                />
              ) : null}
              {isAdmin && (vetSection === "internacion" || !vetSection) ? <InternacionTarifasEditor /> : null}
            </>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function InternacionTarifasEditor() {
  const locationsQ = useQuery({ queryKey: ["locations"], queryFn: getLocations });
  const locations = (locationsQ.data?.items ?? []).filter((x) => x.active);
  const [locationId, setLocationId] = useState("");
  useEffect(() => {
    if (locationId) return;
    const primary =
      locations.find((x) => x.is_primary && x.active) ?? locations.find((x) => x.active) ?? null;
    if (primary) setLocationId(primary.id);
  }, [locations, locationId]);
  if (!locations.length) return null;
  return (
    <section className="card-soft p-5">
      <h2 className="font-display text-xl font-bold text-primary">Tarifas de internación</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Tarifas de referencia. El ingreso se gestiona en Hospitalización. Los cargos pendientes se cobran en Cargos de internación.
      </p>
      <label className="mt-3 block text-sm text-muted-foreground">
        Sede{" "}
        <select
          className="ml-1 rounded-md border border-border bg-background px-2 py-1.5 text-sm"
          value={locationId}
          onChange={(e) => setLocationId(e.target.value)}
        >
          {locations.map((loc) => (
            <option key={loc.id} value={loc.id}>
              {loc.name}
            </option>
          ))}
        </select>
      </label>
      {locationId ? (
        <div className="mt-4">
          <VeterinaryHospTariffsPanel locationId={locationId} mode="tarifas" />
        </div>
      ) : null}
    </section>
  );
}

function CatalogRead({
  title,
  items,
  empty,
  note,
}: {
  title: string;
  items: CatalogItem[];
  empty: string;
  note?: string;
}) {
  return (
    <section className="card-soft p-5">
      <h2 className="font-display text-xl font-bold text-primary">{title}</h2>
      {note ? <p className="mt-1 text-sm text-muted-foreground">{note}</p> : null}
      {items.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="mt-3 grid gap-2">
          {items.map((item) => (
            <li key={item.id} className="flex gap-3 rounded-xl bg-secondary/60 px-4 py-3 text-sm">
              {item.image_url ? (
                <img
                  src={resolveMediaUrl(item.image_url)}
                  alt=""
                  width={64}
                  height={64}
                  className="h-16 w-16 shrink-0 rounded-xl object-cover"
                />
              ) : null}
              <div>
                <span className="font-medium">{item.name}</span>
                {item.price != null ? <span> · {cop(item.price)}</span> : <span> · Precio por definir</span>}
                {item.price_note ? <p className="mt-1 text-xs text-muted-foreground">{item.price_note}</p> : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
