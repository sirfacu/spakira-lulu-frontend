import { describe, expect, it } from "vitest";
import {
  parseVatRate,
  vatBreakdown,
  vatConfigFromSettings,
  vatRateLabel,
  vatRowLabel,
} from "@/lib/vat";
import {
  chargeIncludedVatText,
  chargeSummaryText,
  paymentChargeBreakdown,
} from "@/lib/payment-fee";
import { boldWhatsAppPaymentMessage } from "@/lib/bold-payment-message";
import { validateIssuer } from "@/lib/invoice-issuer";
import { viewMonthFinance } from "@/lib/report-modules";
import type { PaymentMethod } from "@/lib/spa-queries";
import { cop } from "@/lib/format";

const ADDED = { rate: 19, included: false };
const INCLUDED = { rate: 19, included: true };

const bold = {
  code: "bold",
  label: "Bold",
  charges_commission: true,
  commission_percent: 3,
  commission_fixed: 0,
  client_charge_enabled: true,
  client_charge_kind: "percent",
  client_charge_value: 7,
} as unknown as PaymentMethod;

describe("vatBreakdown (espejo de app/vat.py)", () => {
  it("modo sumado: 72.760 → IVA 13.824 → 86.584", () => {
    expect(vatBreakdown(72_760, ADDED)).toEqual({
      rate: 19,
      base: 72_760,
      amount: 13_824,
      included: false,
      total: 86_584,
    });
  });

  it("modo incluido: 72.760 → base 61.143 + IVA 11.617", () => {
    const v = vatBreakdown(72_760, INCLUDED);
    expect(v.total).toBe(72_760);
    expect(v.base).toBe(61_143);
    expect(v.amount).toBe(11_617);
  });

  it("sin IVA deja el monto igual", () => {
    expect(vatBreakdown(72_760.5, null)).toEqual({
      rate: null,
      base: null,
      amount: 0,
      included: null,
      total: 72_760.5,
    });
  });
});

describe("vatConfigFromSettings", () => {
  it("solo con responsable y tarifa > 0", () => {
    expect(vatConfigFromSettings({ vat_responsible: true, vat_rate: 19 })).toEqual(ADDED);
    expect(
      vatConfigFromSettings({ vat_responsible: true, vat_rate: "19", prices_include_vat: true }),
    ).toEqual(INCLUDED);
    expect(vatConfigFromSettings({ vat_responsible: false, vat_rate: 19 })).toBeNull();
    expect(vatConfigFromSettings({ vat_responsible: true, vat_rate: null })).toBeNull();
    expect(vatConfigFromSettings({ vat_responsible: true, vat_rate: 0 })).toBeNull();
    expect(vatConfigFromSettings(undefined)).toBeNull();
  });
});

describe("etiquetas y tarifa", () => {
  it("formato es-CO", () => {
    expect(vatRateLabel(19)).toBe("19\u00A0%");
    expect(vatRateLabel(19.5)).toBe("19,5\u00A0%");
    expect(vatRowLabel({ rate: 19, included: true })).toBe("IVA incluido (19\u00A0%)");
    expect(vatRowLabel({ rate: null, included: false })).toBe("IVA");
  });

  it("parseVatRate acepta coma y rechaza fuera de rango", () => {
    expect(parseVatRate("19")).toBe(19);
    expect(parseVatRate(" 19,5 ")).toBe(19.5);
    expect(parseVatRate("0")).toBeNull();
    expect(parseVatRate("101")).toBeNull();
    expect(parseVatRate("19.555")).toBeNull();
    expect(parseVatRate("abc")).toBeNull();
  });

  it("validateIssuer exige tarifa solo si es responsable", () => {
    const base = { legalName: "", taxId: "", instagram: "" };
    expect(validateIssuer({ ...base, vat: "yes", vatRate: "" }).vatRate).toBeTruthy();
    expect(validateIssuer({ ...base, vat: "yes", vatRate: "19" }).vatRate).toBeUndefined();
    expect(validateIssuer({ ...base, vat: "no", vatRate: "" }).vatRate).toBeUndefined();
  });
});

describe("cobro con IVA", () => {
  it("el monto del link Bold incluye canales + IVA", () => {
    const c = paymentChargeBreakdown(68_000, bold, ADDED);
    expect(c.clientSurcharge).toBe(4_760);
    expect(c.vat.amount).toBe(13_824);
    expect(c.amountDue).toBe(86_584);
    expect(chargeSummaryText(c)).toBe(
      `Subtotal ${cop(68_000)} + Canales electrónicos ${cop(4_760)} + IVA (19\u00A0%) ${cop(13_824)}`,
    );
  });

  it("IVA incluido no cambia el total y lo informa aparte", () => {
    const c = paymentChargeBreakdown(68_000, bold, INCLUDED);
    expect(c.amountDue).toBe(72_760);
    expect(chargeSummaryText(c)).toBe(
      `Subtotal ${cop(68_000)} + Canales electrónicos ${cop(4_760)}`,
    );
    expect(chargeIncludedVatText(c)).toBe(`IVA incluido (19\u00A0%): ${cop(11_617)}`);
  });

  it("sin IVA el cobro queda como antes", () => {
    const c = paymentChargeBreakdown(68_000, bold, null);
    expect(c.amountDue).toBe(72_760);
    expect(c.vat.amount).toBe(0);
    expect(chargeSummaryText(c)).toBe(
      `Subtotal ${cop(68_000)} + Canales electrónicos ${cop(4_760)}`,
    );
  });

  it("el mensaje de WhatsApp lista el IVA", () => {
    const c = paymentChargeBreakdown(68_000, bold, ADDED);
    const text = boldWhatsAppPaymentMessage({
      serviceTotal: c.serviceTotal,
      fee: c.fee,
      amountDue: c.amountDue,
      vat: c.vat,
    });
    expect(text).toContain(`IVA (19\u00A0%): ${cop(13_824)}\nTotal a pagar: *${cop(86_584)}*`);
  });

  it("con IVA incluido el WhatsApp lo muestra debajo del total", () => {
    const c = paymentChargeBreakdown(68_000, bold, INCLUDED);
    const text = boldWhatsAppPaymentMessage({
      serviceTotal: c.serviceTotal,
      fee: c.fee,
      amountDue: c.amountDue,
      vat: c.vat,
    });
    expect(text).toContain(
      `Total a pagar: *${cop(72_760)}*\nIVA incluido (19\u00A0%): ${cop(11_617)}`,
    );
  });
});

describe("viewMonthFinance suma IVA de los módulos elegidos", () => {
  it("cierres viejos sin vat cuentan 0", () => {
    const v = viewMonthFinance(
      {
        modules: {
          spa: { revenue: 100, vat: 19, subtotal: 50 },
          hotel: { revenue: 10, subtotal: 5 },
        },
      },
      [],
    );
    expect(v.vat).toBe(19);
    expect(v.revenue).toBe(110);
  });
});
