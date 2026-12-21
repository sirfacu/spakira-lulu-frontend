/** Helpers puros de la pantalla Rutas. La lógica de WhatsApp/Maps vive en el backend. */

/** YYYY-MM-DD en hora local (no UTC: de noche en Bogotá `toISOString` ya sería "mañana"). */
export function localIsoDate(d: Date = new Date()): string {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

/** Solo se abre en pestaña nueva lo que el backend construye hacia Google Maps. */
export function isSafeMapsUrl(url: string | null | undefined): url is string {
  return typeof url === "string" && url.startsWith("https://www.google.com/maps/dir/");
}

/** Nueva posición al mover una parada ↑/↓ dentro de la ruta; null si ya está en el borde. */
export function stepPosition(index: number, total: number, dir: "up" | "down"): number | null {
  if (dir === "up") return index > 0 ? index - 1 : null;
  return index < total - 1 ? index + 1 : null;
}

/** Chips de la pantalla Rutas (mock A). `domicilio_spa` aún no tiene backend: el chip va deshabilitado. */
export type RutasScope = "colegio" | "domicilio_spa" | "todas";

/** Colegio = recogidas/entregas de hotel; Domicilio spa = `domicilio`; Todas = sin filtro. */
export function scopeIncludesKind(scope: RutasScope, kind: string): boolean {
  if (scope === "todas") return true;
  if (scope === "domicilio_spa") return kind === "domicilio";
  return kind === "pickup" || kind === "dropoff";
}

// --- Recorridos + flota (ODD rutas-flota-odd, Elegida A · Dual roster) -------------
// Toda regla de negocio (pico y placa, authz, tenant) vive en el backend; acá solo se
// formatea lo que el API ya decidió.

export type PicoStatus = "ok" | "restricted" | "not_applicable" | "no_rules" | "unknown";

export type Pico = {
  status: PicoStatus;
  restricted: boolean;
  message: string;
  ciudad?: string | null;
  last_digit?: number | null;
  restricted_digits?: number[];
  weekday?: number | null;
};

export type PicoDay = {
  ciudad: string;
  weekday: number;
  has_rules: boolean;
  restricted_digits: number[];
};

export type VehicleLite = {
  marca?: string | null;
  modelo?: string | null;
  placa?: string | null;
  tipo?: "particular" | "publico" | string | null;
  driver_name?: string | null;
};

const WEEKDAYS: Record<number, string> = {
  1: "lunes",
  2: "martes",
  3: "miércoles",
  4: "jueves",
  5: "viernes",
  6: "sábado",
  7: "domingo",
};

export function tipoLabel(tipo: string | null | undefined): string {
  return tipo === "publico" ? "público" : tipo === "particular" ? "particular" : "—";
}

/** «Renault Kangoo · ABC123». */
export function vehicleSummary(v: VehicleLite | null | undefined): string {
  if (!v) return "Sin vehículo";
  return [[v.marca, v.modelo].filter(Boolean).join(" "), v.placa].filter(Boolean).join(" · ");
}

/** Línea de la lista de recorridos: «Luis · ABC123 · público · 4 paradas» (sin etiquetas AM/PM). */
export function routeMetaLine(r: { vehicle?: VehicleLite | null; stops: unknown[] }): string {
  const n = `${r.stops.length} ${r.stops.length === 1 ? "parada" : "paradas"}`;
  if (!r.vehicle) return `Sin vehículo · ${n}`;
  return [r.vehicle.driver_name, r.vehicle.placa, tipoLabel(r.vehicle.tipo), n]
    .filter(Boolean)
    .join(" · ");
}

/** Texto de cada opción de «Asignar a…»: el destino es el recorrido de un vehículo. */
export function assignTargetLabel(r: { name: string; vehicle?: VehicleLite | null }): string {
  return `${r.name} · ${r.vehicle?.placa ?? "sin vehículo"}`;
}

/** Banner del día: una frase por ciudad. `isToday` cambia «hoy» por el nombre del día. */
export function picoBannerLine(row: PicoDay, isToday: boolean): string {
  const when = isToday ? "hoy" : `el ${WEEKDAYS[row.weekday] ?? "día elegido"}`;
  if (!row.has_rules) return `${row.ciudad}: sin reglas de pico y placa cargadas.`;
  if (!row.restricted_digits.length) return `${row.ciudad}: ${when} no hay restricción.`;
  const digits = row.restricted_digits.join(" y ");
  return `${row.ciudad}: ${when} restringe placas terminadas en ${digits}.`;
}

export function picoTag(p: Pico | null | undefined): {
  label: string;
  tone: "warn" | "ok" | "muted";
} {
  switch (p?.status) {
    case "restricted":
      return { label: "pico", tone: "warn" };
    case "ok":
      return { label: "OK", tone: "ok" };
    case "no_rules":
    case "unknown":
      return { label: "sin regla", tone: "muted" };
    default:
      return { label: "N/A", tone: "muted" };
  }
}

/** Si el 409 del API es «pico y placa», devuelve su mensaje (para ofrecer el override a admin). */
export function picoBlockMessage(detail: unknown): string | null {
  if (!detail || typeof detail !== "object") return null;
  const d = detail as { code?: unknown; message?: unknown };
  if (d.code !== "pico_restricted") return null;
  return typeof d.message === "string" && d.message
    ? d.message
    : "Pico y placa: vehículo restringido ese día.";
}

/** Misma normalización que el backend (`normalize_plate`), para mostrar lo que se guardará. */
export function normalizePlate(raw: string): string {
  return raw.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

export function isValidPlate(raw: string): boolean {
  return /^[A-Z0-9]{5,7}$/.test(normalizePlate(raw));
}
