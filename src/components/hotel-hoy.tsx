import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, resolveMediaUrl } from "@/lib/api";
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
import { ymd } from "@/lib/client-agenda";

type OccupancyCell = {
  kind: string;
  pet_name?: string;
  reservation_id?: string;
  stay_id?: string | null;
  stay_status?: string | null;
  pet_photo_url?: string | null;
};

type OccupancyResponse = {
  location_id: string;
  from: string;
  days: string[];
  spaces: { id: string; name: string; space_class: string; capacity: number }[];
  cells: Record<string, Record<string, OccupancyCell[]>>;
};

type HoyCard = {
  spaceId: string;
  spaceName: string;
  cell: OccupancyCell;
};

type CheckInForm = {
  handed_over_by_name: string;
  handed_over_by_doc: string;
  handed_over_by_phone: string;
  pickup_name: string;
  pickup_doc: string;
  pickup_phone: string;
  food_instructions: string;
  medication_instructions: string;
  belongings: string;
  note: string;
};

const emptyForm = (): CheckInForm => ({
  handed_over_by_name: "",
  handed_over_by_doc: "",
  handed_over_by_phone: "",
  pickup_name: "",
  pickup_doc: "",
  pickup_phone: "",
  food_instructions: "",
  medication_instructions: "",
  belongings: "",
  note: "",
});

function todayIso(): string {
  return ymd(new Date());
}

export function HotelHoy() {
  const qc = useQueryClient();
  const today = todayIso();
  const [locationId, setLocationId] = useState("");
  const [checkInFor, setCheckInFor] = useState<HoyCard | null>(null);
  const [form, setForm] = useState<CheckInForm>(emptyForm);
  const [diaryStay, setDiaryStay] = useState<{ stayId: string; petName: string } | null>(null);
  const [diaryNote, setDiaryNote] = useState("");
  const [diaryType, setDiaryType] = useState("note");

  const locations = useQuery({ queryKey: ["locations"], queryFn: getLocations });
  const locs = locations.data?.items ?? [];
  const activeLocation =
    locationId || locs.find((l) => l.is_primary)?.id || locs[0]?.id || "";

  const occupancy = useQuery({
    queryKey: ["hotel-occupancy-hoy", activeLocation, today],
    enabled: !!activeLocation,
    queryFn: () =>
      api<OccupancyResponse>(
        `/hotel/occupancy?from=${encodeURIComponent(today)}&days=1&location_id=${encodeURIComponent(activeLocation)}`,
      ),
  });

  const events = useQuery({
    queryKey: ["hotel-stay-events", diaryStay?.stayId],
    enabled: !!diaryStay?.stayId,
    queryFn: () =>
      api<{
        events: {
          id: string;
          event_type: string;
          note?: string;
          attendance_on?: string;
          attended?: boolean;
        }[];
      }>(`/hotel/stays/${encodeURIComponent(diaryStay!.stayId)}/events`),
  });

  const cards = useMemo(() => {
    const data = occupancy.data;
    if (!data) return { occupied: [] as HoyCard[], free: [] as { id: string; name: string }[] };
    const occupied: HoyCard[] = [];
    const free: { id: string; name: string }[] = [];
    for (const space of data.spaces) {
      const dayCells = data.cells[space.id]?.[today] ?? [];
      const guests = dayCells.filter((c) => c.kind === "overnight" || c.kind === "daycare");
      if (!guests.length) {
        free.push({ id: space.id, name: space.name });
        continue;
      }
      for (const cell of guests) {
        occupied.push({ spaceId: space.id, spaceName: space.name, cell });
      }
    }
    return { occupied, free };
  }, [occupancy.data, today]);

  const invalidate = async () => {
    await qc.invalidateQueries({ queryKey: ["hotel-occupancy-hoy"] });
    await qc.invalidateQueries({ queryKey: ["hotel-occupancy"] });
    await qc.invalidateQueries({ queryKey: ["hotel-stay-events"] });
  };

  const checkIn = useMutation({
    mutationFn: async () => {
      const reservationId = checkInFor?.cell.reservation_id;
      if (!reservationId) throw new Error("Sin reserva");
      const pickup_people = [];
      if (form.pickup_name.trim()) {
        pickup_people.push({
          name: form.pickup_name.trim(),
          document: form.pickup_doc.trim() || undefined,
          phone: form.pickup_phone.trim() || undefined,
        });
      }
      return api(`/hotel/reservations/${encodeURIComponent(reservationId)}/check-in`, {
        method: "POST",
        body: {
          handed_over_by_name: form.handed_over_by_name.trim() || null,
          handed_over_by_doc: form.handed_over_by_doc.trim() || null,
          handed_over_by_phone: form.handed_over_by_phone.trim() || null,
          pickup_people,
          food_instructions: form.food_instructions.trim() || null,
          medication_instructions: form.medication_instructions.trim() || null,
          belongings: form.belongings.trim() || null,
          note: form.note.trim() || null,
        },
      });
    },
    onSuccess: async () => {
      setCheckInFor(null);
      setForm(emptyForm());
      await invalidate();
    },
  });

  const checkout = useMutation({
    mutationFn: (stayId: string) =>
      api(`/hotel/stays/${encodeURIComponent(stayId)}/checkout`, {
        method: "POST",
        body: { payment_method: "efectivo" },
      }),
    onSuccess: invalidate,
  });

  const addEvent = useMutation({
    mutationFn: async () => {
      if (!diaryStay) throw new Error("Sin estadía");
      const body: Record<string, unknown> = {
        event_type: diaryType,
        note: diaryNote.trim() || null,
      };
      if (diaryType === "attendance") {
        body.attendance_on = today;
        body.attended = true;
      }
      return api(`/hotel/stays/${encodeURIComponent(diaryStay.stayId)}/events`, {
        method: "POST",
        body,
      });
    },
    onSuccess: async () => {
      setDiaryNote("");
      await invalidate();
    },
  });

  const field = (key: keyof CheckInForm, label: string) => (
    <label className="block text-sm">
      <span className="text-muted-foreground">{label}</span>
      <input
        className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
        value={form[key]}
        onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
      />
    </label>
  );

  return (
    <AppShell title="Hotel" subtitle={`Hoy · ${today}`}>
      {locs.length > 1 ? (
        <div className="mb-4">
          <label className="block text-sm">
            <span className="text-muted-foreground">Sede</span>
            <select
              className="mt-1 w-full max-w-xs rounded-xl border border-border bg-background px-3 py-2"
              value={activeLocation}
              onChange={(e) => setLocationId(e.target.value)}
              aria-label="Sede del hotel"
            >
              {locs.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : null}

      {occupancy.isLoading ? (
        <p className="text-sm text-muted-foreground">Cargando ocupación…</p>
      ) : occupancy.isError ? (
        <Empty title="No se pudo cargar" description="Revisá el módulo hotel y la sede." />
      ) : (
        <div className="space-y-6">
          <section>
            <h2 className="mb-3 font-display text-lg font-semibold text-primary">
              Ocupadas / reservadas
            </h2>
            {!cards.occupied.length ? (
              <Empty
                title="Sin mascotas para hoy"
                description="No hay reservas confirmadas en esta sede."
              />
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {cards.occupied.map((card) => {
                  const { spaceName, cell } = card;
                  const inHouse = Boolean(cell.stay_id) && cell.stay_status === "in_house";
                  const canEnter = Boolean(cell.reservation_id) && !cell.stay_id;
                  const photo = cell.pet_photo_url ? resolveMediaUrl(cell.pet_photo_url) : null;
                  const petLabel = cell.pet_name || "Mascota";
                  return (
                    <li
                      key={`${cell.reservation_id}-${spaceName}`}
                      className="flex flex-col gap-3 rounded-2xl border border-border/70 bg-card p-4 shadow-soft"
                    >
                      <div className="flex gap-3">
                        <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-muted">
                          {photo ? (
                            <img
                              src={photo}
                              alt={`Foto de ${petLabel}`}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="grid h-full place-items-center text-xs text-muted-foreground">
                              Sin foto
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-foreground">{petLabel}</p>
                          <p className="text-sm text-muted-foreground">{spaceName}</p>
                          <p className="text-xs text-muted-foreground">
                            {cell.kind === "daycare" ? "Colegio" : "Noche"}
                            {inHouse ? " · En casa" : canEnter ? " · Por ingresar" : ""}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {canEnter ? (
                          <Button
                            type="button"
                            className="rounded-xl"
                            onClick={() => {
                              setForm(emptyForm());
                              setCheckInFor(card);
                            }}
                          >
                            Ingresar
                          </Button>
                        ) : null}
                        {inHouse && cell.stay_id ? (
                          <>
                            <Button
                              type="button"
                              variant="secondary"
                              className="rounded-xl"
                              onClick={() =>
                                setDiaryStay({
                                  stayId: cell.stay_id!,
                                  petName: petLabel,
                                })
                              }
                            >
                              Diario
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              className="rounded-xl"
                              disabled={checkout.isPending}
                              onClick={() => {
                                if (
                                  window.confirm(
                                    `¿Cobrar egreso de ${petLabel}? Se crea la venta del folio.`,
                                  )
                                ) {
                                  checkout.mutate(cell.stay_id!);
                                }
                              }}
                            >
                              Egreso / cobrar
                            </Button>
                          </>
                        ) : null}
                      </div>
                      {checkout.isError ? (
                        <p className="text-xs text-destructive" role="alert">
                          No se pudo hacer el egreso.
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          <section>
            <h2 className="mb-3 font-display text-lg font-semibold text-primary">Libres</h2>
            {!cards.free.length ? (
              <p className="text-sm text-muted-foreground">No hay espacios libres hoy.</p>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {cards.free.map((space) => (
                  <li
                    key={space.id}
                    className="rounded-xl border border-dashed border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground"
                  >
                    {space.name}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      <Dialog open={!!checkInFor} onOpenChange={(open) => !open && setCheckInFor(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              Ingreso · {checkInFor?.cell.pet_name} · {checkInFor?.spaceName}
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            {field("handed_over_by_name", "Quién entrega (nombre)")}
            {field("handed_over_by_doc", "Documento")}
            {field("handed_over_by_phone", "Teléfono")}
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Autorizado a retirar
            </p>
            {field("pickup_name", "Nombre")}
            {field("pickup_doc", "Documento")}
            {field("pickup_phone", "Teléfono")}
            {field("food_instructions", "Comida")}
            {field("medication_instructions", "Medicación")}
            {field("belongings", "Pertenencias")}
            {field("note", "Nota")}
            {checkIn.isError ? (
              <p className="text-sm text-destructive" role="alert">
                No se pudo ingresar.
              </p>
            ) : null}
            <Button
              type="button"
              className="rounded-xl"
              disabled={checkIn.isPending}
              onClick={() => checkIn.mutate()}
            >
              {checkIn.isPending ? "Guardando…" : "Confirmar ingreso"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!diaryStay} onOpenChange={(open) => !open && setDiaryStay(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Diario · {diaryStay?.petName}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <label className="block text-sm">
              <span className="text-muted-foreground">Tipo</span>
              <select
                className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
                value={diaryType}
                onChange={(e) => setDiaryType(e.target.value)}
              >
                <option value="note">Nota</option>
                <option value="feeding">Comida</option>
                <option value="walk">Paseo</option>
                <option value="play">Juego</option>
                <option value="medication">Medicación</option>
                <option value="attendance">Asistencia (colegio hoy)</option>
                <option value="incident">Incidente</option>
              </select>
            </label>
            <label className="block text-sm">
              <span className="text-muted-foreground">Nota</span>
              <textarea
                className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
                rows={3}
                value={diaryNote}
                onChange={(e) => setDiaryNote(e.target.value)}
              />
            </label>
            {addEvent.isError ? (
              <p className="text-sm text-destructive" role="alert">
                No se pudo guardar el evento.
              </p>
            ) : null}
            <Button
              type="button"
              className="rounded-xl"
              disabled={addEvent.isPending}
              onClick={() => addEvent.mutate()}
            >
              Agregar evento
            </Button>
            <ul className="max-h-48 space-y-2 overflow-y-auto text-sm" aria-live="polite">
              {(events.data?.events ?? []).map((ev) => (
                <li key={ev.id} className="rounded-lg border border-border/60 px-3 py-2">
                  <span className="font-medium">{ev.event_type}</span>
                  {ev.attendance_on ? ` · ${ev.attendance_on}` : ""}
                  {ev.note ? ` — ${ev.note}` : ""}
                </li>
              ))}
            </ul>
          </div>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
