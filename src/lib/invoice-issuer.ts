/** Datos del emisor para el comprobante PDF (mismas reglas que `app/business_settings.py`). */
import { parseVatRate } from "@/lib/vat";

export const LEGAL_NAME_MAX = 120;
const TAX_ID_RE = /^[0-9][0-9. -]{0,29}$/;
const INSTAGRAM_RE = /^[A-Za-z0-9._]{1,30}$/;
const INSTAGRAM_URL_RE = /^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([^/?#]+)\/?(?:[?#].*)?$/i;
// eslint-disable-next-line no-control-regex
const CONTROL_RE = /[\x00-\x1f\x7f]/;

export type VatChoice = "" | "no" | "yes";

export function vatChoiceFromApi(value: boolean | null | undefined): VatChoice {
  if (value === true) return "yes";
  if (value === false) return "no";
  return "";
}

export function vatChoiceToApi(choice: VatChoice): boolean | null {
  if (choice === "yes") return true;
  if (choice === "no") return false;
  return null;
}

/** Usuario, @usuario o enlace del perfil → solo el usuario; "" si queda vacío; null si es inválido. */
export function normalizeInstagram(raw: string): string | null {
  let s = raw.trim();
  if (!s) return "";
  const m = INSTAGRAM_URL_RE.exec(s);
  if (m?.[1]) s = m[1];
  s = s.replace(/^@+/, "");
  return INSTAGRAM_RE.test(s) ? s : null;
}

export function normalizeTaxId(raw: string): string | null {
  const s = raw.split(/\s+/).filter(Boolean).join(" ");
  if (!s) return "";
  return TAX_ID_RE.test(s) ? s : null;
}

export type IssuerErrors = Partial<
  Record<
    | "legalName"
    | "taxId"
    | "instagram"
    | "vatRate"
    | "dianResolution"
    | "dianPrefix"
    | "dianRangeFrom"
    | "dianRangeTo"
    | "dianValidFrom"
    | "dianValidTo",
    string
  >
>;

const DIAN_RESOLUTION_RE = /^[A-Za-z0-9][A-Za-z0-9. /-]{0,39}$/;
const DIAN_PREFIX_RE = /^[A-Za-z0-9][A-Za-z0-9-]{0,9}$/;
const DIAN_RANGE_MAX = 2_000_000_000;

export function parseDianRangeBound(raw: string): number | null {
  const s = raw.trim();
  if (!/^[0-9]+$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isInteger(n) || n < 1 || n > DIAN_RANGE_MAX) return null;
  return n;
}

export function instagramError(raw: string): string | undefined {
  if (normalizeInstagram(raw) === null) {
    return "Usá solo el usuario: letras, números, punto o guion bajo.";
  }
  return undefined;
}

export function validateIssuer(input: {
  legalName: string;
  taxId: string;
  instagram?: string;
  vat?: VatChoice;
  vatRate?: string;
}): IssuerErrors {
  const errors: IssuerErrors = {};
  const legal = input.legalName.trim();
  if (CONTROL_RE.test(legal)) errors.legalName = "Hay caracteres no permitidos.";
  else if (legal.length > LEGAL_NAME_MAX) errors.legalName = `Máximo ${LEGAL_NAME_MAX} caracteres.`;
  if (normalizeTaxId(input.taxId) === null) {
    errors.taxId = "Solo números, puntos, espacios y guion (ej. 900.123.456-7).";
  }
  if (input.instagram !== undefined) {
    const ig = instagramError(input.instagram);
    if (ig) errors.instagram = ig;
  }
  if (input.vat === "yes" && parseVatRate(input.vatRate ?? "") === null) {
    errors.vatRate = "Tarifa mayor que 0 y hasta 100, con hasta 2 decimales (ej. 19).";
  }
  return errors;
}

export function validateDianPrep(input: {
  enabled: boolean;
  resolution: string;
  prefix: string;
  rangeFrom: string;
  rangeTo: string;
  validFrom: string;
  validTo: string;
}): IssuerErrors {
  const errors: IssuerErrors = {};
  if (!input.enabled) return errors;
  const resolution = input.resolution.trim().split(/\s+/).filter(Boolean).join(" ");
  if (!resolution) errors.dianResolution = "Completá el número de resolución.";
  else if (CONTROL_RE.test(resolution) || !DIAN_RESOLUTION_RE.test(resolution)) {
    errors.dianResolution = "Letras, números, punto, espacio, barra o guion. Máximo 40.";
  }
  const prefix = input.prefix.trim();
  if (!prefix) errors.dianPrefix = "Completá el prefijo.";
  else if (CONTROL_RE.test(prefix) || !DIAN_PREFIX_RE.test(prefix)) {
    errors.dianPrefix = "Letras, números o guion. Máximo 10.";
  }
  const from = parseDianRangeBound(input.rangeFrom);
  const to = parseDianRangeBound(input.rangeTo);
  if (from === null) errors.dianRangeFrom = "El rango desde tiene que ser un número entero.";
  if (to === null || (from !== null && to < from)) {
    errors.dianRangeTo = "El rango hasta tiene que ser un entero mayor o igual al desde.";
  }
  if (!input.validFrom) errors.dianValidFrom = "Completá la vigencia desde.";
  if (!input.validTo || (input.validFrom && input.validTo < input.validFrom)) {
    errors.dianValidTo = "La vigencia hasta tiene que ser igual o posterior a la de inicio.";
  }
  return errors;
}
