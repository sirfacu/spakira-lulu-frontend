import { cop, copRange, normalizeStatus } from "@/lib/format";
import type { Service } from "@/lib/spa-queries";

export const PENDING_SERVICE_PRICE_LABEL = "A confirmar en la cita";
export const PENDING_SERVICE_PRICE_NOTE =
  "Valor estimado. Puede variar en recepción según la mascota, medicado, tinte u otros adicionales.";
export const COUNTER_VALIDATION_LABEL = "Validar en mostrador";
export const COUNTER_VALIDATION_NOTE =
  "Esta raza no está en la lista tarifada; confirmamos el valor en recepción.";

export type BreedPriceHint = {
  has_profile?: boolean;
  breed_id?: string | null;
  breed_name?: string | null;
  price_min?: number | null;
  price_max?: number | null;
};

export const DEFAULT_PRICE_NOTE =
  "Valor estimado. Puede variar en recepción según la mascota, medicado, tinte u otros adicionales.";
export const HOTEL_SEED_PRICE_NOTE = "Semilla hotel · editable";

export function servicePriceBounds(s: Pick<Service, "price" | "price_min" | "price_max">) {
  const min = s.price_min != null ? Number(s.price_min) : s.price != null ? Number(s.price) : null;
  const max = s.price_max != null ? Number(s.price_max) : min;
  return { min, max };
}

export function isVariableServicePrice(
  s: Pick<Service, "price" | "price_min" | "price_max">,
): boolean {
  if (s.price_min != null && s.price_max == null) return true;
  const { min, max } = servicePriceBounds(s);
  if (min == null || max == null) return false;
  return min !== max;
}

export function isPendingCatalogPrice(
  s: Pick<Service, "price" | "price_min" | "price_max" | "price_pending">,
): boolean {
  if (s.price_pending) return true;
  return s.price == null && s.price_min == null && s.price_max == null;
}

export function servicePriceLabel(
  s: Pick<Service, "price" | "price_min" | "price_max" | "price_pending">,
): string {
  if (isPendingCatalogPrice(s)) return PENDING_SERVICE_PRICE_LABEL;
  const { min, max } = servicePriceBounds(s);
  return copRange(min, max, s.price);
}

export function servicePriceHeadline(
  s: Pick<Service, "price" | "price_min" | "price_max" | "price_pending">,
): string {
  if (isPendingCatalogPrice(s)) return PENDING_SERVICE_PRICE_LABEL;
  if (s.price_min != null && s.price_max == null) {
    return `Desde ${cop(Number(s.price_min))}`;
  }
  if (isVariableServicePrice(s)) {
    return `Desde ${servicePriceLabel(s)}`;
  }
  return servicePriceLabel(s);
}

/** Inicio: hotel muestra el valor de lista, no el de festivo o temporada. */
export function servicePriceHeadlineForHome(
  s: Pick<Service, "price" | "price_min" | "price_max" | "price_pending" | "category">,
): string {
  const headline = servicePriceHeadline(s);
  if ((s.category || "spa") !== "hotel") return headline;
  if (isPendingCatalogPrice(s)) return headline;
  return `${headline} base`;
}

export const VET_PRICE_NOTE = "Valor de referencia. El monto final se confirma en recepción.";

export function servicePriceNote(
  s: Pick<Service, "price_note" | "price_min" | "price_max" | "price_pending" | "category">,
): string {
  const customNote = s.price_note?.trim() ?? "";
  if ((s.category || "spa") === "veterinary") {
    if (customNote && customNote !== DEFAULT_PRICE_NOTE && customNote !== PENDING_SERVICE_PRICE_NOTE) {
      return customNote;
    }
    return VET_PRICE_NOTE;
  }
  if ((s.category || "spa") === "hotel") {
    if (!customNote || customNote === HOTEL_SEED_PRICE_NOTE) return "";
    return customNote;
  }
  if (customNote) return customNote;
  if (isPendingCatalogPrice({ price_pending: s.price_pending ?? false, price: null, price_min: s.price_min ?? null, price_max: s.price_max ?? null })) {
    return PENDING_SERVICE_PRICE_NOTE;
  }
  if (isVariableServicePrice({ price: 0, price_min: s.price_min ?? null, price_max: s.price_max ?? null })) {
    return DEFAULT_PRICE_NOTE;
  }
  return DEFAULT_PRICE_NOTE;
}

/** Monto de la raza que se guarda en la cita y se manda en el correo. */
export function breedChargeValueLabel(
  hint: Pick<BreedPriceHint, "price_min"> | null | undefined,
): string | null {
  if (hint?.price_min == null) return null;
  return cop(hint.price_min);
}

/** Rango de la tarifa. Solo para el staff; no sale en el correo. */
export function breedChargeQuoteLabel(
  hint: Pick<BreedPriceHint, "price_min" | "price_max"> | null | undefined,
): string | null {
  if (hint?.price_min == null) return null;
  return copRange(hint.price_min, hint.price_max ?? hint.price_min);
}

export function breedPriceHeadline(hint: BreedPriceHint | null | undefined): string | null {
  if (hint?.price_min == null) return null;
  return `Desde ${cop(hint.price_min)}`;
}

export function breedPriceDetailLabel(hint: BreedPriceHint | null | undefined): string | null {
  if (hint?.price_min == null) return null;
  const { price_min: min, price_max: max } = hint;
  if (max != null && max !== min) return copRange(min, max);
  return cop(min);
}

export function breedPriceNote(hint: BreedPriceHint | null | undefined): string {
  const breed = hint?.breed_name?.trim();
  if (breed) {
    return `Referencial para ${breed}. Valor estimado; puede variar en recepción.`;
  }
  return DEFAULT_PRICE_NOTE;
}

export function servicePriceHeadlineForClient(
  s: Pick<Service, "price" | "price_min" | "price_max" | "price_pending">,
  breedHint?: BreedPriceHint | null,
  petSelected = false,
): string {
  const breed = breedPriceHeadline(breedHint);
  if (breed) return breed;
  if (petSelected && breedHint && !breedHint.has_profile) return COUNTER_VALIDATION_LABEL;
  return servicePriceHeadline(s);
}

export function servicePriceNoteForClient(
  s: Pick<Service, "price_note" | "price_min" | "price_max" | "price_pending">,
  breedHint?: BreedPriceHint | null,
  petSelected = false,
): string {
  if (breedHint?.price_min != null) return breedPriceNote(breedHint);
  if (petSelected && breedHint && !breedHint.has_profile) return COUNTER_VALIDATION_NOTE;
  return servicePriceNote(s);
}

export function servicePriceModeFromService(
  s: Pick<Service, "price" | "price_min" | "price_max">,
): "fixed" | "variable" {
  return isVariableServicePrice(s) ? "variable" : "fixed";
}

export function fixedPriceSummary(price: number): string {
  return cop(price);
}

export function appointmentShowsChargedPrice(
  a: { status?: string; price_pending?: boolean },
  isCliente: boolean,
): boolean {
  if (!isCliente) return true;
  if (a.price_pending) return false;
  const st = normalizeStatus(a.status);
  return st === "enproceso" || st === "finalizada";
}
