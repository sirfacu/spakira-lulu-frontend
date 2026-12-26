import { useEffect, useId, useRef, useState } from "react";
import { Camera, ImagePlus, MessageCircle, QrCode, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { uploadPhoto, resolveMediaUrl } from "@/lib/api";
import {
  boldWhatsAppPaymentMessage,
  isBoldPaymentMethod,
  type BoldChannel,
} from "@/lib/bold-payment-message";
import { cop } from "@/lib/format";
import {
  TECH_SERVICES_LABEL,
  chargeIncludedVatText,
  chargeSummaryText,
  formatClientChargeLabel,
  formatPaymentCommissionTariff,
  paymentChargeBreakdown,
  paymentMethodSelectLabel,
  type PaymentCharge,
} from "@/lib/payment-fee";
import { createBoldPaymentLink, fetchBoldPaymentLink, type PaymentMethod } from "@/lib/spa-queries";
import { recallBoldLink, rememberBoldLink } from "@/lib/register-payment";
import { buildWhatsAppLink } from "@/lib/whatsapp-link";
import type { VatConfig } from "@/lib/vat";

function deviceAmountNote(charge: PaymentCharge): string {
  const parts = ["servicio"];
  if (charge.clientSurcharge > 0) parts.push(TECH_SERVICES_LABEL.toLowerCase());
  if (charge.vat.amount > 0 && !charge.vat.included) parts.push("IVA");
  return parts.length > 1 ? ` (${parts.join(" + ")})` : "";
}

function boldLinkIdFromUrl(url: string | null | undefined): string | null {
  const m = String(url || "").match(/LNK_[A-Z0-9]+/i);
  return m ? m[0].toUpperCase() : null;
}

export type BoldCheckoutContext = {
  petName?: string | null | undefined;
  serviceName?: string | null | undefined;
  ownerName?: string | null | undefined;
  ownerPhone?: string | null | undefined;
  ownerWhatsapp?: string | null | undefined;
  ownerPiiMasked?: boolean | null | undefined;
  tradeName?: string | null | undefined;
  /** URL de sesión Bold cuando exista la pasarela; opcional hoy. */
  paymentSessionUrl?: string | null | undefined;
  /** Id del link vigente (LNK_…), si la URL no lo trae. */
  paymentLinkId?: string | null | undefined;
  appointmentId?: string | null | undefined;
  saleId?: string | null | undefined;
};

type Props = {
  methods: PaymentMethod[];
  methodCode: string;
  onMethodChange: (code: string) => void;
  evidenceUrl: string;
  onEvidenceUrl: (url: string) => void;
  disabled?: boolean;
  /** Neto del servicio/productos (antes de comisión del medio). */
  baseTotal?: number;
  /** IVA del negocio; el servidor lo vuelve a calcular al cerrar. */
  vat?: VatConfig | null;
  /** Contexto para canales Bold (aparato / WhatsApp). */
  boldContext?: BoldCheckoutContext | null;
  boldChannel?: BoldChannel;
  onBoldChannelChange?: (channel: BoldChannel) => void;
  /** `false`: sin link por WhatsApp; solo queda el datáfono y no se elige canal. */
  allowBoldLink?: boolean;
  /** Cuando poll/webhook confirma PAID — p.ej. marcar checkbox pagado. */
  onBoldPaid?: (status: { process_result?: string | null }) => void;
  /** `cobro`: registrar el pago de una cita ya cerrada. */
  purpose?: "cierre" | "cobro";
  /** Sin recuadro de tarifa (no mostrar el costo interno del medio). */
  hideChargeInfo?: boolean;
  /** Subida privada: devuelve la clave del archivo (no una URL pública). */
  uploadEvidence?: (file: File) => Promise<string>;
};

export function PaymentMethodFields({
  methods,
  methodCode,
  onMethodChange,
  evidenceUrl,
  onEvidenceUrl,
  disabled,
  baseTotal,
  vat,
  boldContext,
  boldChannel: boldChannelProp,
  onBoldChannelChange,
  allowBoldLink = true,
  onBoldPaid,
  purpose = "cierre",
  hideChargeInfo,
  uploadEvidence,
}: Props) {
  const selectId = useId();
  const isCobro = purpose === "cobro";
  const [localPreview, setLocalPreview] = useState<{ url: string | null; name: string } | null>(
    null,
  );
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [linkBusy, setLinkBusy] = useState(false);
  const [checkBusy, setCheckBusy] = useState(false);
  const [liveSessionUrl, setLiveSessionUrl] = useState<string | null>(null);
  const [linkStatus, setLinkStatus] = useState<string | null>(null);
  const [linkPaid, setLinkPaid] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [localChannel, setLocalChannel] = useState<BoldChannel>("device");
  const selected = methods.find((m) => m.code === methodCode);
  const needsEvidence = Boolean(selected?.require_evidence);
  const base = typeof baseTotal === "number" ? baseTotal : null;
  const charge = base != null && selected ? paymentChargeBreakdown(base, selected, vat) : null;
  const amountDue = charge?.amountDue ?? null;
  const showBoldChannels = allowBoldLink && isBoldPaymentMethod(selected) && Boolean(boldContext);
  const channel = boldChannelProp ?? localChannel;

  const setChannel = (next: BoldChannel) => {
    if (onBoldChannelChange) onBoldChannelChange(next);
    else setLocalChannel(next);
  };

  useEffect(() => {
    if (!showBoldChannels) return;
    setLocalChannel("device");
    setLiveSessionUrl(null);
    setLinkStatus(null);
    setLinkPaid(false);
    setCheckError(null);
    setCooldown(0);
  }, [showBoldChannels, methodCode, amountDue]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((n) => n - 1), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  const appointmentId = boldContext?.appointmentId || null;
  const remembered =
    appointmentId && amountDue != null ? recallBoldLink(appointmentId, amountDue) : null;
  const sessionUrl =
    liveSessionUrl || boldContext?.paymentSessionUrl || remembered?.url || null;
  const liveLinkId =
    boldLinkIdFromUrl(sessionUrl) ||
    (liveSessionUrl ? null : boldContext?.paymentLinkId || remembered?.payment_link || null);

  useEffect(
    () => () => {
      if (localPreview?.url) URL.revokeObjectURL(localPreview.url);
    },
    [localPreview],
  );

  const checkBoldPayment = async () => {
    const lid = liveLinkId;
    if (!lid || cooldown > 0) return;
    setCheckBusy(true);
    setCheckError(null);
    try {
      const st = await fetchBoldPaymentLink(lid);
      setLinkStatus(st.status);
      if (st.paid) {
        setLinkPaid(true);
        onBoldPaid?.(st);
      } else {
        setLinkPaid(false);
        setCooldown(15);
      }
    } catch (e) {
      setLinkPaid(false);
      setCheckError(e instanceof Error ? e.message : "No se pudo consultar Bold");
      setCooldown(15);
    } finally {
      setCheckBusy(false);
    }
  };

  const onPick = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("El archivo supera 5 MB. Elige uno más liviano.");
      return;
    }
    setUploading(true);
    try {
      if (uploadEvidence) {
        const key = await uploadEvidence(file);
        setLocalPreview({
          url: file.type.startsWith("image/") ? URL.createObjectURL(file) : null,
          name: file.name,
        });
        onEvidenceUrl(key);
      } else {
        const up = await uploadPhoto(file);
        onEvidenceUrl(up.url);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo subir el comprobante");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
      if (cameraRef.current) cameraRef.current.value = "";
    }
  };

  const openBoldWhatsApp = async () => {
    if (!selected || !charge || !boldContext) return;
    if (boldContext.ownerPiiMasked) {
      toast.error("El WhatsApp del dueño está oculto para este rol. Pide ayuda a un administrador.");
      return;
    }
    setLinkBusy(true);
    let payUrl = sessionUrl;
    try {
      if (!payUrl) {
        const link = await createBoldPaymentLink({
          amount: charge.amountDue,
          description: [
            boldContext.tradeName || "Spa Kira",
            boldContext.petName,
            boldContext.serviceName,
          ]
            .filter(Boolean)
            .join(" · "),
          appointment_id: boldContext.appointmentId || undefined,
          sale_id: boldContext.saleId || undefined,
        });
        if (boldContext.appointmentId) {
          rememberBoldLink(boldContext.appointmentId, charge.amountDue, link);
        }
        payUrl = link.url;
        setLiveSessionUrl(link.url);
      }
    } catch (e) {
      toast.error("No se pudo crear el link de Bold. Intenta de nuevo en unos minutos.");
      setLinkBusy(false);
      return;
    } finally {
      setLinkBusy(false);
    }
    const message = boldWhatsAppPaymentMessage({
      ownerName: boldContext.ownerName,
      petName: boldContext.petName,
      serviceName: boldContext.serviceName,
      tradeName: boldContext.tradeName,
      serviceTotal: charge.serviceTotal,
      fee: charge.passToClient ? charge.fee : 0,
      amountDue: charge.amountDue,
      vat: charge.vat,
      paymentSessionUrl: payUrl,
    });
    const href = buildWhatsAppLink(boldContext.ownerWhatsapp || boldContext.ownerPhone, message);
    if (!href) {
      toast.error("No hay WhatsApp ni teléfono en la ficha del dueño.");
      return;
    }
    window.open(href, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <Label htmlFor={selectId}>Medio de pago</Label>
        <Select value={methodCode || undefined} onValueChange={onMethodChange} disabled={disabled}>
          <SelectTrigger id={selectId} className="h-11 rounded-xl">
            <SelectValue placeholder="Elige cómo pagó" />
          </SelectTrigger>
          <SelectContent>
            {methods.map((m) => (
              <SelectItem key={m.code} value={m.code}>
                {paymentMethodSelectLabel(m)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {!hideChargeInfo &&
      selected &&
      charge &&
      (charge.passToClient ? charge.clientSurcharge > 0 : charge.mediumTariff > 0) ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          <p className="font-medium">
            {selected.label}
            {charge.passToClient
              ? ` · ${formatClientChargeLabel(selected)} ${TECH_SERVICES_LABEL}`
              : formatPaymentCommissionTariff(selected)
                ? ` · tarifa ${formatPaymentCommissionTariff(selected)} (costo del spa)`
                : ""}
          </p>
          <p className="mt-0.5 text-amber-900/80">
            {charge.passToClient
              ? `Cargo al cliente «${TECH_SERVICES_LABEL}».`
              : "Sin cargo al cliente: la tarifa entra como costo (baja el margen)."}
          </p>
          <p className="mt-1 tabular-nums">
            {charge.passToClient ? (
              <>
                {chargeSummaryText(charge)} ={" "}
                <span className="font-semibold">cobrar {cop(charge.amountDue)}</span>
                {chargeIncludedVatText(charge) ? ` · ${chargeIncludedVatText(charge)}` : null}
              </>
            ) : (
              <>
                Cobrar {cop(charge.amountDue)}
                <span className="text-amber-900/70"> · costo {cop(charge.mediumTariff)}</span>
              </>
            )}
          </p>
        </div>
      ) : null}

      {showBoldChannels && charge ? (
        <div className="space-y-3 rounded-2xl border border-dashed border-border bg-secondary/20 p-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Canal Bold
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              disabled={disabled}
              aria-pressed={channel === "device"}
              onClick={() => setChannel("device")}
              className={`rounded-xl border px-3 py-2.5 text-left text-sm transition-colors ${
                channel === "device"
                  ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                  : "border-border bg-card hover:bg-secondary/50"
              }`}
            >
              <span className="flex items-center gap-2 font-medium">
                <QrCode className="h-4 w-4 text-primary" aria-hidden />
                Aparato Bold (QR / datáfono)
              </span>
              <span className="mt-1 block text-[11px] text-muted-foreground">
                El cliente paga en el dispositivo de la recepción
              </span>
            </button>
            <button
              type="button"
              disabled={disabled}
              aria-pressed={channel === "whatsapp"}
              onClick={() => setChannel("whatsapp")}
              className={`rounded-xl border px-3 py-2.5 text-left text-sm transition-colors ${
                channel === "whatsapp"
                  ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                  : "border-border bg-card hover:bg-secondary/50"
              }`}
            >
              <span className="flex items-center gap-2 font-medium">
                <MessageCircle className="h-4 w-4 text-primary" aria-hidden />
                Link por WhatsApp
              </span>
              <span className="mt-1 block text-[11px] text-muted-foreground">
                Abre WhatsApp con monto, detalle y texto listo
              </span>
            </button>
          </div>

          {channel === "device" ? (
            <div className="flex gap-3 rounded-xl bg-slate-100 px-3 py-2.5 text-xs text-slate-700">
              <div
                className="h-12 w-12 shrink-0 rounded-lg opacity-70"
                style={{
                  background:
                    "repeating-linear-gradient(90deg,#0f172a 0 4px,#fff 4px 8px), repeating-linear-gradient(#0f172a 0 4px,#fff 4px 8px)",
                  backgroundBlendMode: "multiply",
                }}
                aria-hidden
              />
              <p>
                Cobra{" "}
                <span className="font-semibold text-foreground">{cop(charge.amountDue)}</span> en el
                Bold de mostrador
                {deviceAmountNote(charge)}. Cuando el datáfono apruebe, activa «Confirmación de pago validada» y {isCobro ? "registra el cobro" : "finaliza"}.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-[11px] text-muted-foreground">Vista previa del mensaje</p>
              <pre className="whitespace-pre-wrap rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 font-sans text-xs leading-relaxed text-emerald-950">
                {boldWhatsAppPaymentMessage({
                  ownerName: boldContext?.ownerName,
                  petName: boldContext?.petName,
                  serviceName: boldContext?.serviceName,
                  tradeName: boldContext?.tradeName,
                  serviceTotal: charge.serviceTotal,
                  fee: charge.passToClient ? charge.fee : 0,
                  amountDue: charge.amountDue,
                  vat: charge.vat,
                  paymentSessionUrl: sessionUrl,
                })}
              </pre>
              <Button
                type="button"
                className="h-10 w-full rounded-xl bg-emerald-600 text-white hover:bg-emerald-700"
                disabled={disabled || linkBusy || !charge.amountDue}
                onClick={() => void openBoldWhatsApp()}
              >
                <MessageCircle className="mr-2 h-4 w-4" />
                {linkBusy ? "Creando link Bold…" : "Abrir WhatsApp con link Bold"}
              </Button>
              <p className="text-[11px] text-muted-foreground">
                Al abrir se crea el link Bold por el total a cobrar ({cop(charge.amountDue)}).
              </p>
              <Button
                type="button"
                variant="outline"
                className="h-10 w-full rounded-xl"
                disabled={disabled || checkBusy || !liveLinkId || cooldown > 0 || (linkPaid && !isCobro)}
                aria-describedby="bold-link-status"
                onClick={() => void checkBoldPayment()}
              >
                {checkBusy ? "Consultando…" : linkPaid ? "Pago confirmado" : "Validar pago en Bold"}
              </Button>
              <p
                id="bold-link-status"
                role="status"
                aria-live="polite"
                className="text-xs text-muted-foreground"
              >
                {!liveLinkId
                  ? "Primero abre WhatsApp para crear el link."
                  : checkBusy
                    ? "Consultando el pago en Bold…"
                    : linkPaid
                      ? isCobro
                        ? "Bold confirmó el pago."
                        : "Bold confirmó el pago. Al cerrar se vuelve a consultar."
                      : cooldown > 0
                        ? `Aún no ha pagado. Reintenta en ${cooldown} s.${isCobro ? "" : " Puedes cerrar: queda por cobrar."}`
                        : isCobro
                          ? "Consulta Bold para confirmar el pago."
                          : "Consulta Bold. Si aún no ha pagado, puedes reintentar o cerrar: queda por cobrar."}
              </p>
              {checkError ? (
                <p role="alert" className="text-xs text-destructive">
                  {checkError}. Vuelve a intentar{isCobro ? "." : " o cierra: queda por cobrar."}
                </p>
              ) : null}
            </div>
          )}
        </div>
      ) : null}

      {needsEvidence ? (
        <div className="rounded-2xl border border-dashed border-border bg-secondary/30 p-3">
          <p className="text-xs text-muted-foreground">
            {selected?.label} requiere el comprobante (foto{uploadEvidence ? ", captura o PDF" : " o captura"}).
          </p>
          <input
            ref={fileRef}
            type="file"
            accept={`image/jpeg,image/png,image/webp,image/gif${uploadEvidence ? ",application/pdf" : ""}`}
            className="hidden"
            onChange={(e) => void onPick(e.target.files?.[0])}
          />
          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => void onPick(e.target.files?.[0])}
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-10 rounded-xl"
              disabled={disabled || uploading}
              onClick={() => fileRef.current?.click()}
            >
              <ImagePlus className="mr-2 h-4 w-4" />
              Adjuntar archivo
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-10 rounded-xl"
              disabled={disabled || uploading}
              onClick={() => cameraRef.current?.click()}
            >
              <Camera className="mr-2 h-4 w-4" />
              {uploading ? "Subiendo…" : "Abrir cámara"}
            </Button>
          </div>
          {evidenceUrl ? (
            <div className="relative mt-3 inline-block">
              {uploadEvidence && !localPreview?.url ? (
                <p role="status" className="max-w-56 truncate rounded-xl border px-3 py-2 text-xs">
                  Comprobante cargado{localPreview?.name ? `: ${localPreview.name}` : ""}
                </p>
              ) : (
                <img
                  src={uploadEvidence ? (localPreview?.url ?? "") : resolveMediaUrl(evidenceUrl)}
                  alt="Comprobante de pago"
                  width={96}
                  height={96}
                  className="h-24 w-24 rounded-xl object-cover ring-1 ring-border"
                />
              )}
              <Button
                type="button"
                variant="secondary"
                size="icon"
                aria-label="Quitar comprobante"
                className="absolute -right-2 -top-2 h-7 w-7 rounded-full"
                onClick={() => onEvidenceUrl("")}
                disabled={disabled}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
