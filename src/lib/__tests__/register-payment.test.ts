import { describe, expect, it } from "vitest";

import { ApiError } from "../api";
import {
  canRegisterSalePayment,
  checkPaymentForm,
  deliveryMessage,
  paymentFailure,
  recallBoldLink,
  rememberBoldLink,
  reusableBoldLink,
  totalChangeText,
  type PaymentForm,
  type PaymentPreview,
  type PreviewMethod,
} from "../register-payment";

const method = (
  code: string,
  total: number,
  extra: Partial<PreviewMethod> = {},
): PreviewMethod => ({
  code,
  label: code,
  require_evidence: false,
  is_bold: false,
  surcharge: 0,
  vat_amount: 0,
  total,
  ...extra,
});

const activeLink = {
  payment_link: "LNK_1",
  url: "https://checkout.bold.co/LNK_1",
  amount: 53500,
  status: "ACTIVE",
};

const preview: PaymentPreview = {
  appointment_id: "a1",
  pet_name: "Artemis",
  owner: null,
  invoice_number: "F-1",
  paid: false,
  current: {
    payment_method: "nequi",
    payment_method_label: "Nequi",
    payment_status: "pendiente",
    total: 53500,
    surcharge: 3500,
    vat_amount: 0,
    payment_evidence_url: null,
  },
  methods: [
    method("efectivo", 50000),
    method("nequi", 50000, { require_evidence: true }),
    method("bold", 53500, { is_bold: true }),
  ],
  bold_link: null,
};

const form = (patch: Partial<PaymentForm>): PaymentForm => ({
  methodCode: "efectivo",
  channel: "device",
  evidenceKey: "",
  datafonoConfirmed: false,
  replaceLinkConfirmed: false,
  serverAskedToReplace: false,
  ...patch,
});

describe("registrar cobro", () => {
  it("manda el medio y el total que se mostró", () => {
    expect(checkPaymentForm(preview, form({}))).toEqual({
      ok: true,
      body: { payment_method: "efectivo", expected_total: 50000 },
    });
    expect(checkPaymentForm(preview, form({ methodCode: "" })).ok).toBe(false);
  });

  it("exige comprobante, salvo que el del cierre sea privado y del mismo medio", () => {
    expect(checkPaymentForm(preview, form({ methodCode: "nequi" })).ok).toBe(false);
    const stored = (url: string) => ({
      ...preview,
      current: { ...preview.current, payment_evidence_url: url },
    });
    expect(
      checkPaymentForm(stored("tenants/t/payment_evidence/x.jpg"), form({ methodCode: "nequi" }))
        .ok,
    ).toBe(true);
    // Una URL pública antigua el servidor no la acepta: hay que subirlo de nuevo.
    expect(checkPaymentForm(stored("https://x/y.jpg"), form({ methodCode: "nequi" })).ok).toBe(
      false,
    );
  });

  it("datáfono pide la casilla y link va con su canal", () => {
    expect(checkPaymentForm(preview, form({ methodCode: "bold" })).ok).toBe(false);
    expect(
      checkPaymentForm(preview, form({ methodCode: "bold", datafonoConfirmed: true })),
    ).toMatchObject({
      ok: true,
      body: { bold_channel: "datafono", bold_payment_confirmed: true },
    });
    expect(
      checkPaymentForm(preview, form({ methodCode: "bold", channel: "whatsapp" })),
    ).toMatchObject({
      ok: true,
      body: { bold_channel: "link" },
    });
  });

  it("con link activo, otro medio exige confirmación explícita", () => {
    const p = { ...preview, bold_link: activeLink };
    expect(checkPaymentForm(p, form({})).ok).toBe(false);
    expect(checkPaymentForm(p, form({ replaceLinkConfirmed: true }))).toMatchObject({
      ok: true,
      body: { confirm_active_link: true },
    });
    const viaLink = checkPaymentForm(p, form({ methodCode: "bold", channel: "whatsapp" }));
    expect(viaLink.ok && viaLink.body.confirm_active_link).toBeFalsy();
    expect(checkPaymentForm(preview, form({ serverAskedToReplace: true })).ok).toBe(false);
  });

  it("reutiliza el link vigente del mismo valor y no crea otro", () => {
    expect(reusableBoldLink(activeLink, 53500)).toBe(activeLink);
    expect(reusableBoldLink(activeLink, 50000)).toBeNull();
    expect(reusableBoldLink({ ...activeLink, status: "EXPIRED" }, 53500)).toBeNull();
    rememberBoldLink("a1", 53500, activeLink);
    expect(recallBoldLink("a1", 53500)?.url).toBe(activeLink.url);
    expect(recallBoldLink("a2", 53500)).toBeNull();
  });

  it("muestra antes y después, y explica fallos y envío", () => {
    expect(totalChangeText(53500, 50000)).toMatch(/^Antes .*53\.500 → Ahora .*50\.000$/);
    expect(totalChangeText(50000, 50000)).toBeNull();
    expect(paymentFailure(new ApiError(409, "Cambió", { code: "total_changed" })).code).toBe(
      "total_changed",
    );
    expect(paymentFailure(new ApiError(0, "red")).message).toContain("no se cobra dos veces");
    expect(deliveryMessage({ email_queued: true })).toContain("se está enviando");
    expect(deliveryMessage({ reason: "error_envio" })).toContain("No pudimos enviar");
    expect(deliveryMessage({})).toContain("no se envió");
  });

  it("en Ventas solo aplica a citas activas sin pagar", () => {
    const sale = {
      source: "cita",
      status: "activa",
      appointment_id: "a1",
      payment_status: "pendiente",
    };
    expect(canRegisterSalePayment(sale)).toBe(true);
    expect(canRegisterSalePayment({ ...sale, payment_status: "pagado" })).toBe(false);
    expect(canRegisterSalePayment({ ...sale, status: "anulada" })).toBe(false);
    expect(canRegisterSalePayment({ ...sale, source: "mostrador", appointment_id: null })).toBe(
      false,
    );
  });
});
