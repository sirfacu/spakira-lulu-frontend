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

export type IssuerErrors = Partial<Record<"legalName" | "taxId" | "instagram" | "vatRate", string>>;

export function validateIssuer(input: {
  legalName: string;
  taxId: string;
  instagram: string;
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
  if (normalizeInstagram(input.instagram) === null) {
    errors.instagram = "Usá solo el usuario: letras, números, punto o guion bajo.";
  }
  if (input.vat === "yes" && parseVatRate(input.vatRate ?? "") === null) {
    errors.vatRate = "Tarifa mayor que 0 y hasta 100, con hasta 2 decimales (ej. 19).";
  }
  return errors;
}
