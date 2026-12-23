/**
 * IVA: espejo de `app/vat.py` solo para vista previa. El total que vale es el del servidor.
 * Base gravable = subtotal − descuento + recargos; pesos enteros, mitad hacia arriba.
 */

export type VatConfig = { rate: number; included: boolean };

export type VatSettings = {
  vat_responsible?: boolean | null;
  vat_rate?: number | string | null;
  prices_include_vat?: boolean | null;
};

export type VatBreakdown = {
  rate: number | null;
  base: number | null;
  amount: number;
  included: boolean | null;
  total: number;
};

export const VAT_DEFAULT_RATE = 19;

export function vatConfigFromSettings(settings: VatSettings | null | undefined): VatConfig | null {
  if (settings?.vat_responsible !== true) return null;
  const rate = Number(settings.vat_rate);
  if (!Number.isFinite(rate) || rate <= 0 || rate > 100) return null;
  return { rate, included: settings.prices_include_vat === true };
}

function pesos(n: number): number {
  return Math.sign(n) * Math.round(Math.abs(n));
}

export function vatBreakdown(amount: number, cfg: VatConfig | null | undefined): VatBreakdown {
  const value = Number(amount) || 0;
  if (!cfg || value <= 0) {
    return { rate: null, base: null, amount: 0, included: null, total: value };
  }
  const factor = cfg.rate / 100;
  if (cfg.included) {
    const total = pesos(value);
    const base = pesos(total / (1 + factor));
    return { rate: cfg.rate, base, amount: total - base, included: true, total };
  }
  const base = pesos(value);
  const iva = pesos(base * factor);
  return { rate: cfg.rate, base, amount: iva, included: false, total: base + iva };
}

const pctFormat = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 });

/** 19 → "19 %", 19.5 → "19,5 %" (espacio duro: no se parte entre número y %). */
export function vatRateLabel(rate: number | null | undefined): string {
  const n = Number(rate);
  if (rate == null || !Number.isFinite(n)) return "";
  return `${pctFormat.format(n)}\u00A0%`;
}

export function vatRowLabel(v: Pick<VatBreakdown, "rate" | "included">): string {
  const name = v.included ? "IVA incluido" : "IVA";
  const rate = vatRateLabel(v.rate);
  return rate ? `${name} (${rate})` : name;
}

/** Texto del campo → tarifa válida (0 < t ≤ 100, hasta 2 decimales, acepta coma) o null. */
export function parseVatRate(input: string): number | null {
  const raw = input.trim().replace(",", ".");
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(raw)) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0 || n > 100) return null;
  return n;
}
