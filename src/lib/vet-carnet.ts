/**
 * Carné de vacunas documento (módulo Veterinaria). ODD: odd/tasks/carnet-vacunas-odd.md §2c.
 * Helpers puros + cliente HTTP. La regla de negocio (estado, ventanas, «oficial») vive en el backend;
 * acá solo se presenta y se valida el formulario para dar feedback antes del 400/422.
 */
import { api, ApiError, getApiBase, getToken } from "@/lib/api";
import { normalizeRole } from "@/lib/roles";

export type DoseStatus = "none" | "overdue" | "upcoming" | "valid";
export type ValidationStatus = "none" | "owner_submitted" | "vet_confirmed";

export type CarnetDose = {
  id: string;
  vaccine_name: string;
  applied_on: string | null;
  next_due_on: string | null;
  lot: string | null;
  source: string | null;
  validation_status: ValidationStatus;
  veterinarian_name: string | null;
  veterinarian_tp: string | null;
  has_label: boolean;
  status: DoseStatus;
  days_until: number | null;
};

export type CarnetReminder = {
  dose_id: string;
  vaccine_name: string;
  next_due_on: string;
  days_until: number;
  window: 0 | 7 | 15 | 30;
};

export type CarnetView = {
  pet: {
    id: string;
    name: string;
    species: string;
    breed: string;
    color: string;
    sex: string;
    life_date: string | null;
    life_date_kind: string;
    photo_url: string;
    allergies: string;
  };
  owners: { name: string; link_role: string }[];
  doses: CarnetDose[];
  reminders: CarnetReminder[];
  summary: { overdue: number; upcoming: number; pending_vet: number };
  can_print: boolean;
  today: string;
};

export type CarnetPrint = {
  official: boolean;
  generated_on: string;
  branding: {
    trade_name: string;
    short_name: string;
    brand_name: string;
    logo_url: string;
    theme_id: string;
    city: string;
  };
  pet: {
    id: string;
    name: string;
    species: string;
    breed: string;
    color: string;
    sex: string;
    birth_date: string | null;
    photo_url: string;
    allergies: string;
  };
  owners: { name: string; phone: string; link_role: string }[];
  doses: {
    vaccine_name: string;
    applied_on: string | null;
    next_due_on: string | null;
    lot: string | null;
    veterinarian_name: string | null;
    veterinarian_tp: string | null;
    status: DoseStatus;
  }[];
  excluded_unconfirmed: number;
  disclaimer: string;
};

export type CarnetUser =
  | {
      role?: string | null;
      veterinary_enabled?: boolean;
      veterinary_capabilities?: string[];
    }
  | null
  | undefined;

/** Quién usa los endpoints `/me/...` (dueño) y quién los `/veterinary/...` (staff). */
export function carnetAudience(user: CarnetUser): "owner" | "staff" {
  return normalizeRole(user?.role) === "cliente" ? "owner" : "staff";
}

/**
 * ¿Mostrar la entrada al carné? Módulo OFF ⇒ nunca (el backend igual responde 404).
 * Cliente: sí con módulo ON. Staff: admin o colaborador con alguna capacidad vet.*.
 */
export function canOpenCarnet(user: CarnetUser): boolean {
  if (!user?.veterinary_enabled) return false;
  const role = normalizeRole(user.role);
  if (role === "cliente" || role === "admin") return true;
  if (role !== "colaborador") return false;
  return (user.veterinary_capabilities ?? []).some((c) => c.startsWith("vet."));
}

/** Confirmar/registrar dosis oficiales: admin o vet.write (igual que el backend). */
export function canConfirmDoses(user: CarnetUser): boolean {
  if (!user?.veterinary_enabled) return false;
  const role = normalizeRole(user.role);
  if (role === "admin") return true;
  return role === "colaborador" && (user.veterinary_capabilities ?? []).includes("vet.write");
}

export function carnetBasePath(petId: string, audience: "owner" | "staff"): string {
  const id = encodeURIComponent(petId);
  return audience === "owner" ? `/me/pets/${id}/carnet` : `/veterinary/pets/${id}/carnet`;
}

// --------------------------------------------------------------------------- presentación

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

function parseIso(iso: string | null | undefined): { y: number; m: number; d: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/.exec(iso ?? "");
  if (!match) return null;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (m < 1 || m > 12 || d < 1) return null;
  if (d > new Date(Date.UTC(y, m, 0)).getUTCDate()) return null; // 31 feb, etc.
  return { y, m, d };
}

/** «10 nov 2026». Sin `new Date(iso)`: evita el corrimiento de un día por zona horaria. */
export function formatCarnetDate(iso: string | null | undefined): string {
  const p = parseIso(iso);
  return p ? `${p.d} ${MONTHS[p.m - 1]} ${p.y}` : "—";
}

/** «10/11/26» para los sellos del impreso. */
export function formatStampDate(iso: string | null | undefined): string {
  const p = parseIso(iso);
  if (!p) return "—";
  return `${String(p.d).padStart(2, "0")}/${String(p.m).padStart(2, "0")}/${String(p.y).slice(-2)}`;
}

/** Hoy como YYYY-MM-DD en America/Bogotá (no UTC: de noche `toISOString` ya sería «mañana»). */
export function todayBogotaIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function doseStatusMeta(dose: Pick<CarnetDose, "status" | "validation_status">): {
  label: string;
  tone: "danger" | "warn" | "ok" | "muted";
} {
  switch (dose.status) {
    case "overdue":
      return { label: "Vencida", tone: "danger" };
    case "upcoming":
      return { label: "Próxima", tone: "warn" };
    case "valid":
      return { label: "Vigente", tone: "ok" };
    default:
      return { label: "Sin próxima dosis", tone: "muted" };
  }
}

export function validationLabel(status: ValidationStatus | string | null | undefined): string {
  if (status === "vet_confirmed") return "Confirmada por MV";
  if (status === "owner_submitted") return "Registrada por el dueño · pendiente de MV";
  return "Sin validar";
}

export function reminderText(r: Pick<CarnetReminder, "window" | "days_until" | "vaccine_name">): string {
  if (r.days_until <= 0) return `${r.vaccine_name}: vence hoy`;
  if (r.days_until === 1) return `${r.vaccine_name}: vence mañana`;
  return `${r.vaccine_name}: vence en ${r.days_until} días`;
}

/** Sellos del impreso: N por hoja. */
export function chunk<T>(items: T[], size: number): T[][] {
  if (size < 1) throw new Error("size debe ser ≥ 1");
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** Iniciales para el escudo cuando no hay logo. «Spa Kira» → «SK». */
export function crestInitials(name: string | null | undefined): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "•";
  return words
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

// --------------------------------------------------------------------------- formulario

export type DoseForm = {
  vaccine_name: string;
  applied_on: string;
  lot: string;
  next_due_on: string;
  veterinarian_tp: string;
};

export const MAX_INTERVAL_DAYS = 3660;

function toUtcDays(p: { y: number; m: number; d: number }): number {
  return Date.UTC(p.y, p.m - 1, p.d) / 86_400_000;
}

/** Espejo del validador del backend: devuelve el mensaje o null si está bien. */
export function validateDoseForm(
  form: DoseForm,
  opts: { today: string; requireTp?: boolean },
): string | null {
  if (!form.vaccine_name.trim()) return "Escribí el nombre de la vacuna.";
  if (form.vaccine_name.trim().length > 120) return "El nombre de la vacuna es muy largo (máx. 120).";
  if (form.lot.trim().length > 60) return "El lote es muy largo (máx. 60).";
  const applied = parseIso(form.applied_on);
  if (!applied) return "Indicá la fecha de aplicación.";
  const today = parseIso(opts.today);
  if (applied.y < 2000) return "La fecha de aplicación es demasiado antigua.";
  if (today && toUtcDays(applied) > toUtcDays(today)) return "La fecha de aplicación no puede ser futura.";
  if (form.next_due_on.trim()) {
    const due = parseIso(form.next_due_on);
    if (!due) return "La próxima dosis tiene una fecha inválida.";
    if (toUtcDays(due) < toUtcDays(applied)) return "La próxima dosis no puede ser anterior a la aplicación.";
    if (toUtcDays(due) - toUtcDays(applied) > MAX_INTERVAL_DAYS) return "La próxima dosis está demasiado lejos.";
  }
  if (opts.requireTp) {
    const tp = form.veterinarian_tp.trim();
    if (tp.length < 3) return "Ingresá tu tarjeta profesional (TP).";
    if (tp.length > 40) return "La TP es muy larga.";
  }
  return null;
}

export const EMPTY_DOSE_FORM: DoseForm = {
  vaccine_name: "",
  applied_on: "",
  lot: "",
  next_due_on: "",
  veterinarian_tp: "",
};

export function doseFormToBody(form: DoseForm, opts: { withTp: boolean }) {
  return {
    vaccine_name: form.vaccine_name.trim(),
    applied_on: form.applied_on,
    lot: form.lot.trim() || null,
    next_due_on: form.next_due_on.trim() || null,
    ...(opts.withTp ? { veterinarian_tp: form.veterinarian_tp.trim() } : {}),
  };
}

/** Etiqueta: solo JPG/PNG hasta 5 MB (mismo criterio que el backend, que además mira magic bytes). */
export const LABEL_MAX_BYTES = 5 * 1024 * 1024;
export function labelFileError(file: { type: string; size: number } | null | undefined): string | null {
  if (!file) return "Elegí una foto.";
  if (!["image/jpeg", "image/png"].includes(file.type)) return "La etiqueta debe ser JPG o PNG.";
  if (file.size <= 0) return "El archivo está vacío.";
  if (file.size > LABEL_MAX_BYTES) return "La imagen supera el máximo de 5 MB.";
  return null;
}

// --------------------------------------------------------------------------- HTTP

export const carnetQueryKey = (petId: string, audience: "owner" | "staff") =>
  ["vet-carnet", audience, petId] as const;
export const carnetPrintQueryKey = (petId: string, audience: "owner" | "staff") =>
  ["vet-carnet-print", audience, petId] as const;

export function fetchCarnet(petId: string, audience: "owner" | "staff") {
  return api<CarnetView>(carnetBasePath(petId, audience));
}

export function fetchCarnetPrint(petId: string, audience: "owner" | "staff") {
  return api<CarnetPrint>(`${carnetBasePath(petId, audience)}/print`);
}

export function addCarnetDose(
  petId: string,
  audience: "owner" | "staff",
  form: DoseForm,
): Promise<CarnetDose> {
  return api<CarnetDose>(`${carnetBasePath(petId, audience)}/doses`, {
    method: "POST",
    body: doseFormToBody(form, { withTp: audience === "staff" }),
  });
}

export function confirmCarnetDose(doseId: string, veterinarianTp: string): Promise<CarnetDose> {
  return api<CarnetDose>(`/veterinary/carnet/doses/${encodeURIComponent(doseId)}/confirm`, {
    method: "POST",
    body: { veterinarian_tp: veterinarianTp.trim() },
  });
}

export function deleteCarnetDose(petId: string, doseId: string) {
  return api<{ ok: boolean }>(`${carnetBasePath(petId, "owner")}/doses/${encodeURIComponent(doseId)}`, {
    method: "DELETE",
  });
}

function authHeaders(): Record<string, string> {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function uploadCarnetLabel(
  petId: string,
  audience: "owner" | "staff",
  doseId: string,
  file: File,
): Promise<void> {
  const body = new FormData();
  body.append("file", file);
  const res = await fetch(
    `${getApiBase()}${carnetBasePath(petId, audience)}/doses/${encodeURIComponent(doseId)}/label`,
    { method: "POST", headers: authHeaders(), body, credentials: "include" },
  );
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const j = (await res.json()) as { detail?: unknown };
      if (typeof j.detail === "string") detail = j.detail;
    } catch {
      /* cuerpo no JSON */
    }
    throw new ApiError(res.status, detail || "No se pudo subir la etiqueta");
  }
}

/** La etiqueta es privada: se pide con credenciales y se muestra como blob (no hay URL pública). */
export async function fetchCarnetLabelBlob(
  petId: string,
  audience: "owner" | "staff",
  doseId: string,
): Promise<Blob> {
  const res = await fetch(
    `${getApiBase()}${carnetBasePath(petId, audience)}/doses/${encodeURIComponent(doseId)}/label`,
    { headers: authHeaders(), credentials: "include" },
  );
  if (!res.ok) throw new ApiError(res.status, "No se pudo cargar la etiqueta");
  return res.blob();
}
