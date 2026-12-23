import type { PaymentMethod } from "@/lib/spa-queries";
import { cop } from "@/lib/format";
import { vatBreakdown, vatRowLabel, type VatConfig } from "@/lib/vat";

export const TECH_SERVICES_LABEL = "Canales electrónicos";

function roundMoney(n: number) {
  return Math.round(n * 100) / 100;
}

/** Tarifa del medio (% + fijo) sobre el servicio. */
export function mediumTariffAmount(baseTotal: number, method: PaymentMethod | null | undefined) {
  const base = Math.max(0, Number(baseTotal) || 0);
  if (!method?.charges_commission) return 0;
  const percent = Number(method.commission_percent) || 0;
  const fixed = Number(method.commission_fixed) || 0;
  return roundMoney(base * (percent / 100) + fixed);
}

/** Adicional al cliente si el cargo está activo. */
export function clientSurchargeAmount(baseTotal: number, method: PaymentMethod | null | undefined) {
  const base = Math.max(0, Number(baseTotal) || 0);
  const enabled = method?.client_charge_enabled ?? method?.commission_pass_to_client ?? false;
  if (!method || !enabled) return 0;
  const value = Number(method.client_charge_value) || 0;
  if (value <= 0) return 0;
  const kind = method.client_charge_kind === "fixed" ? "fixed" : "percent";
  if (kind === "fixed") return roundMoney(value);
  return roundMoney(base * (value / 100));
}

/** Comisión / cargo / IVA: amountDue y costo absorbido. Sin `vat` el IVA no aplica. */
export function paymentChargeBreakdown(
  baseTotal: number,
  method: PaymentMethod | null | undefined,
  vat?: VatConfig | null,
) {
  const base = Math.max(0, Number(baseTotal) || 0);
  const tariff = mediumTariffAmount(base, method);
  const passToClient = method?.client_charge_enabled ?? method?.commission_pass_to_client ?? false;
  const fee = passToClient ? clientSurchargeAmount(base, method) : tariff;
  const beforeVat = roundMoney(passToClient ? base + clientSurchargeAmount(base, method) : base);
  const tax = vatBreakdown(beforeVat, vat);
  return {
    serviceTotal: roundMoney(base),
    fee: roundMoney(fee),
    amountDue: tax.total,
    percent: Number(method?.commission_percent) || 0,
    fixed: Number(method?.commission_fixed) || 0,
    passToClient: Boolean(passToClient),
    mediumTariff: tariff,
    clientSurcharge: clientSurchargeAmount(base, method),
    vat: tax,
  };
}

export type PaymentCharge = ReturnType<typeof paymentChargeBreakdown>;

/** Línea bajo el total: "Subtotal $X + Canales electrónicos $Y + IVA (19 %) $Z"; vacío si no hay recargos. */
export function chargeSummaryText(charge: PaymentCharge): string {
  const parts: string[] = [];
  if (charge.clientSurcharge > 0)
    parts.push(`${TECH_SERVICES_LABEL} ${cop(charge.clientSurcharge)}`);
  const vat = charge.vat;
  if (vat.amount > 0 && !vat.included) parts.push(`${vatRowLabel(vat)} ${cop(vat.amount)}`);
  return parts.length ? [`Subtotal ${cop(charge.serviceTotal)}`, ...parts].join(" + ") : "";
}

/** IVA que ya viene dentro del total: "IVA incluido (19 %): $Z"; vacío si no aplica. */
export function chargeIncludedVatText(charge: PaymentCharge): string {
  const vat = charge.vat;
  return vat.amount > 0 && vat.included ? `${vatRowLabel(vat)}: ${cop(vat.amount)}` : "";
}

/** Ej. "3% + $300" */
export function formatPaymentCommissionTariff(method: PaymentMethod): string {
  if (!method.charges_commission) return "";
  const bits: string[] = [];
  const pct = Number(method.commission_percent) || 0;
  const fixed = Number(method.commission_fixed) || 0;
  if (pct > 0) bits.push(`${pct}%`);
  if (fixed > 0) bits.push(cop(fixed));
  return bits.join(" + ");
}

/** Lo que se suma al cliente, ej. "+7%" o "+$2.000"; vacío si el cargo está apagado. */
export function formatClientChargeLabel(method: PaymentMethod): string {
  const enabled = method.client_charge_enabled ?? method.commission_pass_to_client ?? false;
  const value = Number(method.client_charge_value) || 0;
  if (!enabled || value <= 0) return "";
  return method.client_charge_kind === "fixed" ? `+${cop(value)}` : `+${value}%`;
}

/** La tarifa del medio es costo interno: el selector solo muestra lo que paga el cliente. */
export function paymentMethodSelectLabel(method: PaymentMethod): string {
  const clientCharge = formatClientChargeLabel(method);
  const evidence = method.require_evidence ? " · con evidencia" : "";
  const feeBit = clientCharge ? ` · ${clientCharge} al cliente` : "";
  return `${method.label}${feeBit}${evidence}`;
}
