/** Reglas del diálogo "Registrar cobro" (módulo spa). El servidor recalcula y decide. */

import { ApiError } from "@/lib/api";
import { cop } from "@/lib/format";

export type PreviewMethod = {
  code: string;
  label: string;
  require_evidence: boolean;
  is_bold: boolean;
  surcharge: number;
  vat_amount: number;
  total: number;
};

export type PreviewBoldLink = {
  payment_link: string;
  url: string;
  amount: number;
  status: string;
};

export type PaymentPreview = {
  appointment_id: string;
  pet_name: string | null;
  owner: {
    id: string;
    full_name?: string | null;
    email?: string | null;
    phone?: string | null;
    whatsapp?: string | null;
    document_id?: string | null;
    pii_masked?: boolean;
  } | null;
  invoice_number: string;
  paid: boolean;
  current: {
    payment_method: string | null;
    payment_method_label: string | null;
    payment_status: string | null;
    total: number;
    surcharge: number;
    vat_amount: number;
    payment_evidence_url: string | null;
  };
  methods: PreviewMethod[];
  bold_link: PreviewBoldLink | null;
};

export type InvoiceDelivery = {
  email_queued?: boolean;
  email_notifications?: { sent?: boolean; email?: string | null }[];
  whatsapp_notifications?: { sent?: boolean; link?: string | null }[];
  whatsapp_links?: { owner_id?: string; full_name?: string | null; link: string }[];
  reason?: string;
};

export type MarkPaidInput = {
  payment_method: string;
  expected_total: number;
  payment_evidence_url?: string;
  bold_channel?: "link" | "datafono";
  bold_payment_confirmed?: boolean;
  confirm_active_link?: boolean;
  notify_whatsapp?: boolean;
};

export type MarkPaidResult = {
  ok: boolean;
  already_paid?: boolean;
  paid_at?: string | null;
  payment_method: string;
  total: number;
  invoice_number: string;
  invoice_delivery?: InvoiceDelivery;
};

export const isLegacyEvidenceUrl = (value: string | null | undefined) =>
  /^https?:\/\//i.test((value ?? "").trim());

export const isPrivateEvidence = (value: string | null | undefined) =>
  /^(tenants\/|local:\/\/|s3:\/\/)/.test((value ?? "").trim());

/** `bold` ofrece link o datáfono; cualquier otro código Bold es datáfono. */
export function boldChannelFor(
  method: PreviewMethod | undefined,
  uiChannel: "device" | "whatsapp",
): "link" | "datafono" | undefined {
  if (!method?.is_bold) return undefined;
  if (method.code === "bold" && uiChannel === "whatsapp") return "link";
  return "datafono";
}

const LIVE_LINK = new Set(["ACTIVE", "PROCESSING", "UNKNOWN", "PAID"]);

export const isLiveLink = (status: string) => LIVE_LINK.has(status.toUpperCase());

/** Link que se debe reutilizar en vez de crear otro: vigente y por el mismo valor. */
export function reusableBoldLink(
  link: PreviewBoldLink | null | undefined,
  amount: number | null | undefined,
): PreviewBoldLink | null {
  if (!link || amount == null || !isLiveLink(link.status)) return null;
  return Math.round(link.amount) === Math.round(amount) ? link : null;
}

/** Hay un link sin pagar y se va a cobrar por otra vía: se pide confirmación. */
export function needsActiveLinkConfirm(
  link: PreviewBoldLink | null | undefined,
  channel: "link" | "datafono" | undefined,
  amount: number | undefined,
): boolean {
  if (!link || link.status.toUpperCase() !== "ACTIVE") return false;
  return !(channel === "link" && reusableBoldLink(link, amount));
}

export type PaymentForm = {
  methodCode: string;
  channel: "device" | "whatsapp";
  /** Clave del comprobante recién subido. */
  evidenceKey: string;
  datafonoConfirmed: boolean;
  replaceLinkConfirmed: boolean;
  /** El servidor respondió `bold_link_active` aunque la vista previa no lo mostrara. */
  serverAskedToReplace: boolean;
};

/** Comprobante guardado al cierre que el servidor acepta sin volver a subirlo. */
export function storedEvidenceCovers(preview: PaymentPreview, methodCode: string): boolean {
  return (
    preview.current.payment_method === methodCode &&
    isPrivateEvidence(preview.current.payment_evidence_url)
  );
}

export function checkPaymentForm(
  preview: PaymentPreview,
  form: PaymentForm,
): { ok: true; body: MarkPaidInput } | { ok: false; error: string } {
  const method = preview.methods.find((m) => m.code === form.methodCode);
  if (!method) return { ok: false, error: "Elige el medio de pago." };
  if (method.require_evidence && !form.evidenceKey && !storedEvidenceCovers(preview, method.code)) {
    return { ok: false, error: `Adjunta el comprobante de ${method.label}.` };
  }
  const channel = boldChannelFor(method, form.channel);
  if (channel === "datafono" && !form.datafonoConfirmed) {
    return { ok: false, error: "Activa la casilla «Confirmación de pago validada»." };
  }
  const mustConfirm =
    channel !== "link" &&
    (form.serverAskedToReplace || needsActiveLinkConfirm(preview.bold_link, channel, method.total));
  const wrongAmountLink =
    channel === "link" && needsActiveLinkConfirm(preview.bold_link, channel, method.total);
  if ((mustConfirm || wrongAmountLink) && !form.replaceLinkConfirmed) {
    return { ok: false, error: "Confirma que quieres reemplazar el link de Bold activo." };
  }
  return {
    ok: true,
    body: {
      payment_method: method.code,
      expected_total: method.total,
      ...(method.require_evidence && form.evidenceKey
        ? { payment_evidence_url: form.evidenceKey }
        : {}),
      ...(channel ? { bold_channel: channel } : {}),
      ...(channel === "datafono" ? { bold_payment_confirmed: true } : {}),
      ...(mustConfirm || wrongAmountLink ? { confirm_active_link: true } : {}),
    },
  };
}

export type PaymentFailure = { code: string; message: string };

export function paymentFailure(error: unknown): PaymentFailure {
  if (error instanceof ApiError) {
    if (error.status === 0) {
      return {
        code: "network",
        message:
          "No pudimos confirmar si el cobro quedó registrado. Vuelve a intentarlo: no se cobra dos veces.",
      };
    }
    const detail = error.detail as { code?: unknown } | null;
    const code = detail && typeof detail === "object" ? String(detail.code ?? "") : "";
    if (error.status >= 500) {
      return { code, message: "No se pudo registrar el cobro. Intenta de nuevo en unos minutos." };
    }
    return { code, message: error.message };
  }
  return { code: "", message: "No se pudo registrar el cobro. Intenta de nuevo." };
}

export function deliveryMessage(delivery: InvoiceDelivery | undefined): string {
  if (!delivery) return "Revisa el comprobante en el detalle de la cita.";
  if (delivery.reason) {
    return "No pudimos enviar el comprobante. Puedes descargar el PDF y compartirlo.";
  }
  const whatsapp = (delivery.whatsapp_notifications ?? []).some((n) => n.sent);
  if (delivery.email_queued) {
    return `El comprobante se está enviando por correo${whatsapp ? " y se envió por WhatsApp" : ""}.`;
  }
  const email = (delivery.email_notifications ?? []).some((n) => n.sent);
  if (email) return `El comprobante se envió por correo${whatsapp ? " y por WhatsApp" : ""}.`;
  if (whatsapp) return "El comprobante se envió por WhatsApp.";
  if (delivery.whatsapp_links?.length) {
    return "El comprobante no se envió por correo. Puedes compartirlo por WhatsApp.";
  }
  return "El comprobante no se envió. Revisa el correo del dueño o la configuración de correo.";
}

export function totalChangeText(before: number, after: number): string | null {
  if (Math.round(before) === Math.round(after)) return null;
  return `Antes ${cop(before)} → Ahora ${cop(after)}`;
}

/** Ventas: solo citas con venta activa y factura sin pagar. */
export function canRegisterSalePayment(sale: {
  source?: string | null;
  status?: string | null;
  appointment_id?: string | null;
  payment_status?: string | null;
  ticket_status?: string | null;
}): boolean {
  const payment = (sale.payment_status ?? "").toLowerCase();
  return (
    sale.source === "cita" &&
    Boolean(sale.appointment_id) &&
    (sale.status ?? "activa") === "activa" &&
    // Ya hay un pago con comprobante: se confirma en la caja, no se cobra otra vez.
    sale.ticket_status !== "pendiente_validacion" &&
    Boolean(payment) &&
    payment !== "pagado" &&
    payment !== "anulado"
  );
}

// Links creados en esta sesión del navegador, por cita y valor: evita un segundo link
// cuando el formulario se vuelve a montar.
const createdLinks = new Map<string, { url: string; payment_link: string }>();
const linkKey = (appointmentId: string, amount: number) => `${appointmentId}:${Math.round(amount)}`;

export function rememberBoldLink(
  appointmentId: string,
  amount: number,
  link: { url: string; payment_link: string },
) {
  createdLinks.set(linkKey(appointmentId, amount), link);
}

export function recallBoldLink(appointmentId: string, amount: number) {
  return createdLinks.get(linkKey(appointmentId, amount)) ?? null;
}

export function forgetBoldLink(appointmentId: string, amount: number) {
  createdLinks.delete(linkKey(appointmentId, amount));
}
