/**
 * Portal dueño — timeline "Mis servicios" (opción C). Helpers puros, sin React.
 * Hechos del backend en que se apoya (no inventados):
 * - `/auth/me` trae `hotel_enabled` y `veterinary_enabled` también para `cliente`.
 * - `GET/PATCH /me/hotel/reservations` (hotel_owner.py): el PATCH rechaza `starts_on < hoy` con 409.
 * - `/appointments` para cliente devuelve citas de spa; si viniera `services.category = veterinary`, no se muestra como spa.
 * - `GET /me/veterinary/appointments` lista `kira.vet_appointments` del dueño, con exámenes.
 * - `GET /me/veterinary/hospitalizations` lista internaciones del dueño: estado y habitación, sin ficha clínica.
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
  vet: "Veterinaria",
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
  if (status === "pending") return "Esperando confirmación";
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
  pet_id?: string | null;
  pets?: { id?: string | null; name?: string | null } | null;
  services?: { name?: string | null; category?: string | null } | null;
};

export type OwnerVetExam = {
  exam_name: string;
  status: string;
  scheduled_at?: string | null;
};

/** Fila de `GET /me/veterinary/appointments`. */
export type OwnerVetAppointment = {
  id: string;
  starts_at: string | null;
  status: string;
  pet_id: string;
  pet_name: string;
  service_name?: string | null;
  location_name?: string | null;
  vet_name?: string | null;
  exams?: OwnerVetExam[];
};

/** Fila de `GET /me/veterinary/hospitalizations`. */
export type OwnerVetHospitalization = {
  id: string;
  pet_id: string;
  pet_name: string;
  status: string;
  bed_code?: string | null;
  bed_label?: string | null;
  location_name?: string | null;
  admitted_at: string;
  discharged_at?: string | null;
};

export type TimelineItem = {
  key: string;
  module: OwnerModule;
  kind:
    "hotel-stay" | "hotel-daycare" | "spa-appointment" | "vet-appointment" | "vet-hospitalization";
  /** YYYY-MM-DD de inicio (orden). */
  startsOn: string;
  /** YYYY-MM-DD de fin (para decidir "anterior"). */
  endsOn: string;
  /** ISO completo, para mostrar la hora de spa y veterinaria. */
  startsAt?: string;
  title: string;
  petId?: string | undefined;
  petName: string;
  statusLabel: string;
  reservation?: OwnerHotelReservation;
  vetAppointment?: OwnerVetAppointment;
  hospitalization?: OwnerVetHospitalization;
};

/** Cita de `/appointments`. Veterinaria no entra por acá: las consultas viven en otra tabla. */
export function appointmentModule(a: TimelineAppointmentInput): OwnerModule {
  return a.services?.category === "veterinary" ? "vet" : "spa";
}

export function isSpaAgendaService(category?: string | null): boolean {
  const c = (category || "spa").trim().toLowerCase();
  return c === "spa";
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

const VET_STATUS_LABEL: Record<string, string> = {
  pendiente: "Pendiente",
  confirmada: "Confirmada",
  terminada: "Terminada",
  cancelada: "Cancelada",
};

export function vetAppointmentStatusLabel(status: string): string {
  const key = (status || "").trim().toLowerCase();
  return VET_STATUS_LABEL[key] ?? status ?? "—";
}

const EXAM_STATUS_LABEL: Record<string, string> = {
  ordenado: "Pedido",
  agendado: "Agendado",
  terminado: "Terminado",
};

export function vetExamStatusLabel(status: string): string {
  const key = (status || "").trim().toLowerCase();
  return EXAM_STATUS_LABEL[key] ?? status ?? "—";
}

/** Solo los dos estados visibles para el dueño; cualquier otro → null (no se muestra). */
export function vetHospitalizationStatusLabel(status: string): string | null {
  if (status === "active") return "Internada";
  if (status === "discharged") return "Dada de alta";
  return null;
}

/** "Habitación 1 (H-01)"; solo el código si no hay nombre o si son iguales. */
export function hospitalizationBedLabel(
  h: Pick<OwnerVetHospitalization, "bed_code" | "bed_label">,
): string {
  const code = h.bed_code?.trim() ?? "";
  const label = h.bed_label?.trim() ?? "";
  if (label && code && label !== code) return `${label} (${code})`;
  return label || code;
}

export function formatAppointmentHour(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" });
}

/**
 * Une hotel + citas en una sola lista ordenada por fecha. Defensa en profundidad:
 * descarta lo de módulos que no están ON aunque la API lo devolviera. Canceladas fuera.
 */
export function buildOwnerTimeline(input: {
  modules: OwnerModule[];
  hotel: OwnerHotelReservation[];
  appointments: TimelineAppointmentInput[];
  vetAppointments?: OwnerVetAppointment[];
  vetHospitalizations?: OwnerVetHospitalization[];
  /** YYYY-MM-DD local. Una internación activa termina, como mínimo, hoy. */
  today?: string;
}): TimelineItem[] {
  const today = input.today ?? todayIso();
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
        petId: r.pet_id,
        petName: r.pet_name,
        statusLabel: hotelStatusLabel(r.status, r.stay_status),
        reservation: r,
      });
    }
  }

  for (const a of input.appointments) {
    if ((a.status || "").replace(/\s|_/g, "").toLowerCase() === "cancelada") continue;
    // Defensa: una cita de baño con servicio de clínica no se muestra ni como spa ni como vet.
    if (appointmentModule(a) === "vet") continue;
    if (!on.has("spa")) continue;
    const day = isoDay(a.starts_at);
    items.push({
      key: `appt:${a.id}`,
      module: "spa",
      kind: "spa-appointment",
      startsOn: day,
      endsOn: day,
      startsAt: a.starts_at,
      title: `${a.services?.name || "Servicio"} · ${a.pets?.name || "Mascota"}`,
      petId: a.pets?.id ?? a.pet_id ?? undefined,
      petName: a.pets?.name || "Mascota",
      statusLabel: apptStatusLabel(a.status),
    });
  }

  if (on.has("vet")) {
    for (const a of input.vetAppointments ?? []) {
      if ((a.status || "").trim().toLowerCase() === "cancelada") continue;
      if (!a.starts_at) continue;
      const day = todayIso(new Date(a.starts_at));
      items.push({
        key: `vet:${a.id}`,
        module: "vet",
        kind: "vet-appointment",
        startsOn: day,
        endsOn: day,
        startsAt: a.starts_at,
        title: `${a.service_name || "Consulta"} · ${a.pet_name || "Mascota"}`,
        petId: a.pet_id,
        petName: a.pet_name || "Mascota",
        statusLabel: vetAppointmentStatusLabel(a.status),
        vetAppointment: a,
      });
    }
    for (const h of input.vetHospitalizations ?? []) {
      const statusLabel = vetHospitalizationStatusLabel(h.status);
      if (!statusLabel) continue;
      const startsOn = todayIso(new Date(h.admitted_at));
      const lastDay =
        h.status === "active" ? today : todayIso(new Date(h.discharged_at || h.admitted_at));
      items.push({
        key: `hosp:${h.id}`,
        module: "vet",
        kind: "vet-hospitalization",
        startsOn,
        endsOn: lastDay > startsOn ? lastDay : startsOn,
        startsAt: h.admitted_at,
        title: `Internación · ${h.pet_name || "Mascota"}`,
        petId: h.pet_id,
        petName: h.pet_name || "Mascota",
        statusLabel,
        hospitalization: h,
      });
    }
  }

  return items.sort((x, y) => {
    if (x.startsOn !== y.startsOn) return x.startsOn.localeCompare(y.startsOn);
    const ax = x.startsAt || "";
    const ay = y.startsAt || "";
    if (ax !== ay) return ax.localeCompare(ay);
    return x.key.localeCompare(y.key);
  });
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
