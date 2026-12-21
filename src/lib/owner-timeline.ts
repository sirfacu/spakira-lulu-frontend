/**
 * Portal dueño — timeline "Mis servicios" (opción C). Helpers puros, sin React.
 * Hechos del backend en que se apoya (no inventados):
 * - `/auth/me` trae `hotel_enabled` y `veterinary_enabled` también para `cliente`.
 * - `GET/PATCH /me/hotel/reservations` (hotel_owner.py): el PATCH rechaza `starts_on < hoy` con 409.
 * - `/appointments` para cliente devuelve sus citas; `services.category` no viene hoy en ese JSON.
 */
import { normalizeRole } from "@/lib/roles";

export type OwnerModule = "spa" | "hotel" | "vet";
export type OwnerFilter = "all" | OwnerModule;

export const OWNER_TIMELINE_PATH = "/panel/mis-servicios";

type OwnerUserFlags =
  | {
      role?: string | null;
      hotel_enabled?: boolean;
      veterinary_enabled?: boolean;
    }
  | null
  | undefined;

/** Solo el dueño (`cliente`). Sin usuario → no (normalizeRole(undefined) daría cliente). */
export function canAccessOwnerTimeline(user: OwnerUserFlags): boolean {
  if (!user) return false;
  return normalizeRole(user.role) === "cliente";
}

/** Módulos ON para el dueño. Spa siempre; hotel/vet solo si el negocio los activó. */
export function ownerTimelineModules(user: OwnerUserFlags): OwnerModule[] {
  if (!canAccessOwnerTimeline(user)) return [];
  const out: OwnerModule[] = ["spa"];
  if (user?.hotel_enabled) out.push("hotel");
  if (user?.veterinary_enabled) out.push("vet");
  return out;
}

/**
 * El link del menú existe solo si la timeline suma algo sobre "Mi agenda":
 * con solo spa sería un duplicado de `/panel/agenda`.
 */
export function showOwnerTimelineNav(user: OwnerUserFlags): boolean {
  return ownerTimelineModules(user).length > 1;
}

export const MODULE_LABEL: Record<OwnerModule, string> = {
  spa: "Spa",
  hotel: "Hotel",
  vet: "Vet",
};

/** Chips de filtro: "Todos" + módulos ON; sin chips si hay un solo módulo. Colegio nunca es chip. */
export function ownerFilterChips(modules: OwnerModule[]): OwnerFilter[] {
  if (modules.length < 2) return [];
  return ["all", ...modules];
}

/** Filtro vigente o "all" si el módulo ya no está ON. */
export function clampOwnerFilter(filter: OwnerFilter, modules: OwnerModule[]): OwnerFilter {
  if (filter === "all") return "all";
  return modules.includes(filter) ? filter : "all";
}

// ---------------------------------------------------------------- fechas

/** YYYY-MM-DD en hora local (no UTC). */
export function todayIso(d: Date = new Date()): string {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function isoDay(value: string): string {
  return value.slice(0, 10);
}

// ---------------------------------------------------------------- hotel

export type PickupMode = "business_both" | "owner_both" | "business_drop_owner_pick";

export const PICKUP_MODES: readonly PickupMode[] = [
  "business_both",
  "owner_both",
  "business_drop_owner_pick",
];

export const PICKUP_LABELS: Record<PickupMode, string> = {
  business_both: "Negocio recoge y entrega (ida y vuelta)",
  owner_both: "Yo llevo y retiro",
  business_drop_owner_pick: "Ida con traslado · vuelta la hago yo",
};

export function isPickupMode(value: unknown): value is PickupMode {
  return typeof value === "string" && (PICKUP_MODES as readonly string[]).includes(value);
}

/** Fila de `GET /me/hotel/reservations`. */
export type OwnerHotelReservation = {
  id: string;
  service_kind: string;
  status: string;
  starts_on: string;
  ends_on: string;
  pickup_mode?: string | null;
  pickup_location_text?: string | null;
  pickup_location_url?: string | null;
  pet_id: string;
  pet_name: string;
  space_name?: string | null;
  stay_id?: string | null;
  stay_status?: string | null;
  /** Opcional: hoy la API no lo manda. Solo se muestra si es un link https de Bold. */
  payment_url?: string | null;
};

/**
 * Misma regla que el backend: se puede cambiar el traslado mientras `starts_on` no sea
 * anterior a hoy. El servidor sigue siendo la autoridad (409).
 */
export function canChangePickup(
  reservation: Pick<OwnerHotelReservation, "starts_on" | "status">,
  today: string,
): boolean {
  if (reservation.status === "cancelled") return false;
  return isoDay(reservation.starts_on) >= today;
}

export function pickupLockedCopy(): string {
  return "El servicio ya empezó: el traslado no se puede cambiar desde acá. Escribinos si necesitás ajustarlo.";
}

export function hotelKindLabel(serviceKind: string): string {
  return serviceKind === "daycare" ? "Colegio" : "Estadía";
}

export function hotelStatusLabel(status: string, stayStatus?: string | null): string {
  if (status === "cancelled") return "Cancelada";
  if (stayStatus === "in_house") return "En el hotel";
  if (status === "checked_out" || stayStatus === "checked_out") return "Finalizada";
  if (status === "confirmed") return "Confirmada";
  return status || "—";
}

/** Solo links https de Bold (`bold.co` o subdominios). Cualquier otra cosa → null. */
export function safePaymentUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url.trim());
    if (u.protocol !== "https:") return null;
    const host = u.hostname.toLowerCase();
    if (host === "bold.co" || host.endsWith(".bold.co")) return u.toString();
  } catch {
    return null;
  }
  return null;
}

// ---------------------------------------------------------------- timeline

export type TimelineAppointmentInput = {
  id: string;
  starts_at: string;
  status: string;
  pets?: { name?: string | null } | null;
  services?: { name?: string | null; category?: string | null } | null;
};

export type TimelineItem = {
  key: string;
  module: OwnerModule;
  kind: "hotel-stay" | "hotel-daycare" | "spa-appointment" | "vet-appointment";
  /** YYYY-MM-DD de inicio (orden). */
  startsOn: string;
  /** YYYY-MM-DD de fin (para decidir "anterior"). */
  endsOn: string;
  title: string;
  petName: string;
  statusLabel: string;
  reservation?: OwnerHotelReservation;
};

/** Cita → módulo. Vet solo si el servicio lo declara; si no viene la categoría, es spa. */
export function appointmentModule(a: TimelineAppointmentInput): OwnerModule {
  return a.services?.category === "veterinary" ? "vet" : "spa";
}

const APPT_STATUS_LABEL: Record<string, string> = {
  pendiente: "Pendiente",
  enproceso: "En proceso",
  finalizada: "Finalizada",
};

function apptStatusLabel(status: string): string {
  const key = (status || "").replace(/\s|_/g, "").toLowerCase();
  return APPT_STATUS_LABEL[key] ?? status ?? "—";
}

/**
 * Une hotel + citas en una sola lista ordenada por fecha. Defensa en profundidad:
 * descarta lo de módulos que no están ON aunque la API lo devolviera. Canceladas fuera.
 */
export function buildOwnerTimeline(input: {
  modules: OwnerModule[];
  hotel: OwnerHotelReservation[];
  appointments: TimelineAppointmentInput[];
}): TimelineItem[] {
  const on = new Set(input.modules);
  const items: TimelineItem[] = [];

  if (on.has("hotel")) {
    for (const r of input.hotel) {
      if (r.status === "cancelled") continue;
      const daycare = r.service_kind === "daycare";
      items.push({
        key: `hotel:${r.id}`,
        module: "hotel",
        kind: daycare ? "hotel-daycare" : "hotel-stay",
        startsOn: isoDay(r.starts_on),
        endsOn: isoDay(r.ends_on || r.starts_on),
        title: `${r.pet_name} · ${daycare ? "jornada" : "estadía"}`,
        petName: r.pet_name,
        statusLabel: hotelStatusLabel(r.status, r.stay_status),
        reservation: r,
      });
    }
  }

  for (const a of input.appointments) {
    if ((a.status || "").replace(/\s|_/g, "").toLowerCase() === "cancelada") continue;
    const mod = appointmentModule(a);
    if (!on.has(mod)) continue;
    const day = isoDay(a.starts_at);
    items.push({
      key: `appt:${a.id}`,
      module: mod,
      kind: mod === "vet" ? "vet-appointment" : "spa-appointment",
      startsOn: day,
      endsOn: day,
      title: `${a.services?.name || (mod === "vet" ? "Consulta" : "Servicio")} · ${a.pets?.name || "Mascota"}`,
      petName: a.pets?.name || "Mascota",
      statusLabel: apptStatusLabel(a.status),
    });
  }

  return items.sort((x, y) =>
    x.startsOn === y.startsOn ? x.key.localeCompare(y.key) : x.startsOn.localeCompare(y.startsOn),
  );
}

export function filterTimeline(items: TimelineItem[], filter: OwnerFilter): TimelineItem[] {
  return filter === "all" ? items : items.filter((i) => i.module === filter);
}

/** Próximos (fin >= hoy, orden ascendente) y anteriores (más reciente primero). */
export function splitUpcomingPast(
  items: TimelineItem[],
  today: string,
): { upcoming: TimelineItem[]; past: TimelineItem[] } {
  const upcoming = items.filter((i) => i.endsOn >= today);
  const past = items.filter((i) => i.endsOn < today).reverse();
  return { upcoming, past };
}

// ---------------------------------------------------------------- consent gate

/**
 * Gate C bloqueante: con autorizaciones pendientes el contenido no es operable.
 * Hoy no hay API de consent para el dueño (los endpoints son `hotel.operate`); el shell
 * recibe el estado por prop y este helper fija la regla.
 */
export function isTimelineBlocked(pendingConsents: number | null | undefined): boolean {
  return (pendingConsents ?? 0) > 0;
}
