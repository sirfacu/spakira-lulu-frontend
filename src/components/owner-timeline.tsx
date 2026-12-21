import { useMemo, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/ui-kit";
import { api } from "@/lib/api";
import { appointmentsQuery } from "@/lib/spa-queries";
import { cn } from "@/lib/utils";
import {
  MODULE_LABEL,
  PICKUP_LABELS,
  PICKUP_MODES,
  buildOwnerTimeline,
  canChangePickup,
  clampOwnerFilter,
  filterTimeline,
  isPickupMode,
  isTimelineBlocked,
  ownerFilterChips,
  pickupLockedCopy,
  safePaymentUrl,
  splitUpcomingPast,
  todayIso,
  type OwnerFilter,
  type OwnerHotelReservation,
  type OwnerModule,
  type PickupMode,
  type TimelineItem,
} from "@/lib/owner-timeline";

/** La ruta agenda exige claves de search (validateSearch); todas opcionales. */
const AGENDA_SEARCH = {
  google: undefined,
  service: undefined,
  pet: undefined,
  modulo: undefined,
};

const PILL: Record<OwnerModule, string> = {
  spa: "bg-primary/10 text-primary",
  hotel: "bg-accent/15 text-accent",
  vet: "bg-mint/20 text-mint-foreground",
};

function pillLabel(item: TimelineItem): string {
  if (item.kind === "hotel-daycare") return "Colegio";
  if (item.kind === "hotel-stay") return "Estadía";
  return MODULE_LABEL[item.module];
}

function dateRange(item: TimelineItem): string {
  const fmt = (iso: string) => {
    const [y = 1970, m = 1, d = 1] = iso.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("es-CO", { day: "numeric", month: "short" });
  };
  return item.startsOn === item.endsOn
    ? fmt(item.startsOn)
    : `${fmt(item.startsOn)} – ${fmt(item.endsOn)}`;
}

/** Cambio de traslado: único write del dueño en hotel. No hay reservar ni cancelar. */
function PickupEditor({
  reservation,
  today,
}: {
  reservation: OwnerHotelReservation;
  today: string;
}) {
  const qc = useQueryClient();
  const editable = canChangePickup(reservation, today);
  const current: PickupMode | "" = isPickupMode(reservation.pickup_mode)
    ? reservation.pickup_mode
    : "";
  const [mode, setMode] = useState<PickupMode | "">(current);
  const save = useMutation({
    mutationFn: (next: PickupMode) =>
      api(`/me/hotel/reservations/${encodeURIComponent(reservation.id)}`, {
        method: "PATCH",
        body: { pickup_mode: next },
      }),
    onSuccess: async () => {
      toast.success("Traslado actualizado");
      await qc.invalidateQueries({ queryKey: ["me", "hotel-reservations"] });
    },
    onError: (err) => toast.error((err as Error).message || "No se pudo cambiar el traslado"),
  });
  const groupId = `pickup-${reservation.id}`;
  const hintId = `${groupId}-hint`;
  return (
    <fieldset
      className="mt-3 space-y-2"
      disabled={!editable || save.isPending}
      aria-describedby={hintId}
    >
      <legend className="text-sm font-medium text-foreground">Modo de traslado</legend>
      {PICKUP_MODES.map((value) => (
        <label
          key={value}
          className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-border px-3 text-sm has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-70"
        >
          <input
            type="radio"
            name={groupId}
            value={value}
            checked={mode === value}
            onChange={() => setMode(value)}
          />
          <span className="min-w-0">{PICKUP_LABELS[value]}</span>
        </label>
      ))}
      <p id={hintId} className="text-xs text-muted-foreground">
        {editable ? "Podés cambiarlo hasta el día de inicio." : pickupLockedCopy()}
      </p>
      {editable ? (
        <Button
          type="button"
          size="sm"
          className="min-h-11"
          disabled={!mode || mode === current || save.isPending}
          onClick={() => mode && save.mutate(mode)}
        >
          {save.isPending ? "Guardando…" : "Guardar traslado"}
        </Button>
      ) : null}
    </fieldset>
  );
}

function HotelDetail({ item, today }: { item: TimelineItem; today: string }) {
  const r = item.reservation;
  if (!r) return null;
  const pay = safePaymentUrl(r.payment_url);
  return (
    <div className="mt-3 border-t border-border pt-3">
      <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted-foreground">Mascota</dt>
        <dd className="min-w-0 truncate">{r.pet_name}</dd>
        {r.space_name ? (
          <>
            <dt className="text-muted-foreground">Espacio</dt>
            <dd className="min-w-0 truncate">{r.space_name}</dd>
          </>
        ) : null}
        <dt className="text-muted-foreground">Fechas</dt>
        <dd>{dateRange(item)}</dd>
        <dt className="text-muted-foreground">Estado</dt>
        <dd>{item.statusLabel}</dd>
      </dl>
      <PickupEditor reservation={r} today={today} />
      {pay ? (
        <a
          href={pay}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground"
        >
          Abrir pago Bold (sale del sitio)
          <ExternalLink className="h-4 w-4" aria-hidden />
        </a>
      ) : null}
      <p className="mt-3 text-xs text-muted-foreground">
        Reservas y cancelaciones de hotel y colegio se hacen con el negocio.
      </p>
    </div>
  );
}

function TimelineCard({ item, today }: { item: TimelineItem; today: string }) {
  const [open, setOpen] = useState(false);
  const detailId = `tl-${item.key.replace(/\W+/g, "-")}`;
  const isHotel = item.module === "hotel";
  return (
    <li className="min-w-0">
      <p className="mb-1 text-xs font-medium text-muted-foreground">{dateRange(item)}</p>
      <div className="card-soft min-w-0 p-4">
        <div className="flex items-start gap-3">
          <span
            className={cn(
              "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold",
              PILL[item.module],
            )}
          >
            {pillLabel(item)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-foreground">{item.title}</p>
            <p className="text-xs text-muted-foreground">{item.statusLabel}</p>
          </div>
          {isHotel ? (
            <button
              type="button"
              className="min-h-11 shrink-0 rounded-xl px-3 text-sm font-medium text-primary underline-offset-2 hover:underline"
              aria-expanded={open}
              aria-controls={detailId}
              onClick={() => setOpen((v) => !v)}
            >
              {open ? "Cerrar" : "Ver detalle"}
            </button>
          ) : null}
        </div>
        {isHotel && open ? (
          <div id={detailId}>
            <HotelDetail item={item} today={today} />
          </div>
        ) : null}
        {item.module === "spa" ? (
          <p className="mt-2 text-xs text-muted-foreground">
            Pedir, cambiar o cancelar turnos de spa:{" "}
            <Link
              to="/panel/agenda"
              search={AGENDA_SEARCH}
              className="font-medium text-primary underline"
            >
              Mi agenda
            </Link>
            .
          </p>
        ) : null}
        {item.module === "vet" ? (
          <p className="mt-2 text-xs text-muted-foreground">Solo lectura. No se edita desde acá.</p>
        ) : null}
      </div>
    </li>
  );
}

export function OwnerTimeline({
  modules,
  pendingConsents = 0,
  consentGate,
}: {
  modules: OwnerModule[];
  /** Autorizaciones pendientes (gate C). Hoy sin API de dueño: el padre lo pasa cuando exista. */
  pendingConsents?: number;
  consentGate?: ReactNode;
}) {
  const hotelOn = modules.includes("hotel");
  const vetOn = modules.includes("vet");
  const [filter, setFilter] = useState<OwnerFilter>("all");
  const today = todayIso();
  const blocked = isTimelineBlocked(pendingConsents);

  const hotel = useQuery({
    queryKey: ["me", "hotel-reservations"],
    queryFn: () => api<{ items: OwnerHotelReservation[] }>("/me/hotel/reservations"),
    enabled: hotelOn && !blocked,
  });
  const appts = useQuery({ ...appointmentsQuery, enabled: !blocked });

  const active = clampOwnerFilter(filter, modules);
  const chips = ownerFilterChips(modules);
  const items = useMemo(
    () =>
      buildOwnerTimeline({
        modules,
        hotel: hotel.data?.items ?? [],
        appointments: appts.data ?? [],
      }),
    [modules, hotel.data, appts.data],
  );
  const { upcoming, past } = splitUpcomingPast(filterTimeline(items, active), today);
  const loading = hotel.isLoading || appts.isLoading;
  const showVetNote =
    vetOn && (active === "all" || active === "vet") && !items.some((i) => i.module === "vet");

  return (
    <>
      {blocked ? consentGate : null}
      <div
        // Gate C: con autorizaciones pendientes el contenido no es operable ni se lee con lector.
        {...(blocked ? { inert: true, "aria-hidden": true } : {})}
        className="space-y-5"
      >
        {chips.length ? (
          <div role="group" aria-label="Filtrar por módulo" className="flex flex-wrap gap-2">
            {chips.map((chip) => (
              <button
                key={chip}
                type="button"
                aria-pressed={active === chip}
                onClick={() => setFilter(chip)}
                className={cn(
                  "min-h-11 rounded-full border px-4 text-sm font-medium",
                  active === chip
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-foreground",
                )}
              >
                {chip === "all" ? "Todos" : MODULE_LABEL[chip]}
              </button>
            ))}
          </div>
        ) : null}

        {hotel.isError ? (
          <p role="alert" className="text-sm text-destructive">
            No pudimos cargar tus reservas de hotel.
          </p>
        ) : null}

        {loading ? (
          <p className="text-sm text-muted-foreground" aria-live="polite">
            Cargando…
          </p>
        ) : upcoming.length ? (
          <ol className="space-y-4" aria-label="Próximos servicios">
            {upcoming.map((item) => (
              <TimelineCard key={item.key} item={item} today={today} />
            ))}
          </ol>
        ) : (
          <Empty message="No tenés servicios próximos." />
        )}

        {showVetNote ? (
          <div className="card-soft p-4 text-sm text-muted-foreground">
            <p className="font-semibold text-foreground">Veterinaria</p>
            <p className="mt-1">
              Tus consultas, documentos y hospitalización van a verse acá en solo lectura. Todavía
              no están disponibles en el portal: consultá con el negocio.
            </p>
          </div>
        ) : null}

        {past.length ? (
          <details className="rounded-2xl border border-border p-3">
            <summary className="min-h-11 cursor-pointer text-sm font-medium">
              Anteriores ({past.length})
            </summary>
            <ol className="mt-3 space-y-4" aria-label="Servicios anteriores">
              {past.map((item) => (
                <TimelineCard key={item.key} item={item} today={today} />
              ))}
            </ol>
          </details>
        ) : null}
      </div>
    </>
  );
}
