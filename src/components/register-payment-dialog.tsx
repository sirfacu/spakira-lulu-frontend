import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { PaymentMethodFields } from "@/components/payment-method-fields";
import { ApiError, openPaymentEvidence, uploadPaymentEvidence } from "@/lib/api";
import { EvidencePreview } from "@/components/evidence-preview";
import type { BoldChannel } from "@/lib/bold-payment-message";
import { cop } from "@/lib/format";
import {
  boldChannelFor,
  checkPaymentForm,
  deliveryMessage,
  forgetBoldLink,
  isLegacyEvidenceUrl,
  isLiveLink,
  isPrivateEvidence,
  needsActiveLinkConfirm,
  paymentFailure,
  reusableBoldLink,
  storedEvidenceCovers,
  totalChangeText,
  type MarkPaidResult,
} from "@/lib/register-payment";
import {
  getBusinessSettings,
  getPaymentPreview,
  markAppointmentPaid,
  type PaymentMethod,
} from "@/lib/spa-queries";

type Props = {
  /** Cita a cobrar; `null` = cerrado. */
  appointmentId: string | null;
  onClose: () => void;
  /** El cobro quedó (o ya estaba) registrado: refrescar listados. */
  onRegistered: (paidAt: string | null) => void;
  canShareWhatsApp?: boolean;
};

export function RegisterPaymentDialog({ appointmentId, ...props }: Props) {
  if (!appointmentId) return null;
  // La clave reinicia el formulario en cada cita.
  return <RegisterPaymentForm key={appointmentId} appointmentId={appointmentId} {...props} />;
}

type Done = { result: MarkPaidResult | null };

function RegisterPaymentForm({
  appointmentId,
  onClose,
  onRegistered,
  canShareWhatsApp,
}: Props & { appointmentId: string }) {
  const preview = useQuery({
    queryKey: ["payment-preview", appointmentId],
    queryFn: () => getPaymentPreview(appointmentId),
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const business = useQuery({ queryKey: ["business-settings"], queryFn: getBusinessSettings });
  const data = preview.data;

  const [methodCode, setMethodCode] = useState<string | null>(null);
  const [channel, setChannel] = useState<BoldChannel>("device");
  const [evidenceKey, setEvidenceKey] = useState("");
  const [datafonoConfirmed, setDatafonoConfirmed] = useState(false);
  const [replaceLinkConfirmed, setReplaceLinkConfirmed] = useState(false);
  const [serverAskedToReplace, setServerAskedToReplace] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const sending = useRef(false);
  const doneTitleRef = useRef<HTMLParagraphElement>(null);

  // Por defecto, el medio indicado al cerrar.
  const code =
    methodCode ??
    (data?.methods.some((m) => m.code === data.current.payment_method)
      ? (data.current.payment_method ?? "")
      : "");
  const method = data?.methods.find((m) => m.code === code);
  const boldChannel = boldChannelFor(method, channel);
  const link = data?.bold_link ?? null;
  const reusable = reusableBoldLink(link, method?.total);
  const askReplace =
    Boolean(method) &&
    (needsActiveLinkConfirm(link, boldChannel, method?.total) ||
      (serverAskedToReplace && boldChannel !== "link"));
  const change = data && method ? totalChangeText(data.current.total, method.total) : null;

  useEffect(() => {
    if (link && !isLiveLink(link.status)) forgetBoldLink(appointmentId, link.amount);
  }, [appointmentId, link]);

  // Alguien más (o Bold) ya la cobró: que el listado de atrás también se entere.
  const alreadyPaid = Boolean(data?.paid);
  useEffect(() => {
    if (alreadyPaid) onRegistered(new Date().toISOString());
    // Solo al cambiar el estado; `onRegistered` es nuevo en cada render del padre.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alreadyPaid]);

  useEffect(() => {
    if (done) doneTitleRef.current?.focus();
  }, [done]);

  const submit = async (viaLink = false) => {
    if (!data || sending.current) return;
    const check = checkPaymentForm(data, {
      methodCode: code,
      channel: viaLink ? "whatsapp" : channel,
      evidenceKey,
      datafonoConfirmed,
      replaceLinkConfirmed,
      serverAskedToReplace,
    });
    if (!check.ok) {
      setError(check.error);
      return;
    }
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await markAppointmentPaid(appointmentId, check.body);
      setDone({ result });
      onRegistered(result.paid_at ?? null);
    } catch (e) {
      const failure = paymentFailure(e);
      setError(failure.message);
      if (failure.code === "bold_link_active") {
        setServerAskedToReplace(true);
        setReplaceLinkConfirmed(false);
      }
      if (failure.code) void preview.refetch();
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  const methods: PaymentMethod[] = (data?.methods ?? []).map((m) => ({
    id: m.code,
    code: m.code,
    label: m.label,
    require_evidence: m.require_evidence,
    charges_commission: false,
    commission_percent: 0,
    commission_fixed: 0,
  })) as PaymentMethod[];

  const stored = data?.current.payment_evidence_url ?? "";
  const whatsappLinks = canShareWhatsApp
    ? (done?.result?.invoice_delivery?.whatsapp_links ?? [])
    : [];

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent
        showCloseButton={false}
        onCloseAutoFocus={(e) => e.preventDefault()}
        className="max-h-[92vh] max-w-lg overflow-y-auto overscroll-contain rounded-3xl"
      >
        <DialogTitle className="font-display text-xl font-bold text-primary">
          Registrar cobro
        </DialogTitle>
        <DialogDescription>
          {data
            ? [data.pet_name, data.owner?.full_name, `Comprobante ${data.invoice_number}`]
                .filter(Boolean)
                .join(" · ")
            : "Elige el medio con el que pagó el cliente."}
        </DialogDescription>

        {preview.isLoading ? (
          <p role="status" className="text-sm text-muted-foreground">
            Cargando el cobro…
          </p>
        ) : preview.isError && !data ? (
          <div className="space-y-3">
            <p role="alert" className="text-sm text-destructive">
              {preview.error instanceof ApiError &&
              preview.error.status < 500 &&
              preview.error.status
                ? preview.error.message
                : "No se pudo cargar el cobro. Intenta de nuevo."}
            </p>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" className="rounded-xl" onClick={onClose}>
                Cerrar
              </Button>
              <Button type="button" className="rounded-xl" onClick={() => void preview.refetch()}>
                Reintentar
              </Button>
            </div>
          </div>
        ) : done || data?.paid ? (
          <div className="space-y-3">
            <div role="status" className="space-y-1 rounded-xl bg-secondary/60 p-4 text-sm">
              <p ref={doneTitleRef} tabIndex={-1} className="font-semibold text-foreground">
                {!done || done.result?.already_paid
                  ? "Esta cita ya está cobrada."
                  : done.result
                    ? `Cobro registrado: ${cop(done.result.total)}.`
                    : "Cobro registrado. Bold confirmó el pago."}
              </p>
              {done && !done.result?.already_paid ? (
                <p className="text-muted-foreground">
                  {done.result
                    ? deliveryMessage(done.result.invoice_delivery)
                    : "El comprobante se envía a los dueños en segundo plano."}
                </p>
              ) : null}
            </div>
            {whatsappLinks.map((wa) => (
              <Button key={wa.link} asChild variant="outline" className="w-full rounded-xl">
                <a href={wa.link} target="_blank" rel="noopener noreferrer">
                  <MessageCircle className="mr-2 h-4 w-4" aria-hidden />
                  Compartir comprobante por WhatsApp{wa.full_name ? ` · ${wa.full_name}` : ""}
                </a>
              </Button>
            ))}
            <div className="flex justify-end">
              <Button type="button" className="rounded-xl" onClick={onClose}>
                Listo
              </Button>
            </div>
          </div>
        ) : data ? (
          <form
            className="space-y-4"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <PaymentMethodFields
              purpose="cobro"
              hideChargeInfo
              methods={methods}
              methodCode={code}
              onMethodChange={(next) => {
                setMethodCode(next);
                setChannel("device");
                setEvidenceKey("");
                setDatafonoConfirmed(false);
                setReplaceLinkConfirmed(false);
                setError("");
              }}
              evidenceUrl={evidenceKey}
              onEvidenceUrl={setEvidenceKey}
              uploadEvidence={async (file) =>
                (await uploadPaymentEvidence(appointmentId, file)).key
              }
              disabled={busy}
              {...(method ? { baseTotal: method.total } : {})}
              boldChannel={channel}
              onBoldChannelChange={(next) => {
                setChannel(next);
                setDatafonoConfirmed(false);
                setReplaceLinkConfirmed(false);
                setError("");
              }}
              boldContext={{
                petName: data.pet_name,
                ownerName: data.owner?.full_name,
                ownerPhone: data.owner?.phone,
                ownerWhatsapp: data.owner?.whatsapp,
                ownerPiiMasked: data.owner?.pii_masked,
                tradeName: business.data?.trade_name || "Spa Kira",
                appointmentId,
                paymentSessionUrl: reusable?.url,
                paymentLinkId: reusable?.payment_link,
              }}
              onBoldPaid={(status) => {
                if (status.process_result === "marked_paid") {
                  setDone({ result: null });
                  onRegistered(new Date().toISOString());
                } else {
                  void submit(true);
                }
              }}
            />

            {method?.require_evidence && stored ? (
              <div className="text-sm">
                {isLegacyEvidenceUrl(stored) ? (
                  <a
                    className="text-primary underline"
                    href={stored}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Ver comprobante anterior
                  </a>
                ) : isPrivateEvidence(stored) ? (
                  <EvidencePreview
                    label="Ver comprobante guardado"
                    load={() => openPaymentEvidence(appointmentId)}
                  />
                ) : null}
                {storedEvidenceCovers(data, method.code) && !evidenceKey ? (
                  <p className="text-xs text-muted-foreground">
                    Se usará el comprobante guardado, a menos que adjuntes otro.
                  </p>
                ) : null}
              </div>
            ) : null}

            {boldChannel === "datafono" ? (
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border px-4 py-3 text-sm">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 accent-primary"
                  checked={datafonoConfirmed}
                  disabled={busy}
                  onChange={(e) => setDatafonoConfirmed(e.target.checked)}
                />
                <span>
                  Confirmación de pago validada
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    Al activar la casilla confirmas que el datáfono aprobó la operación.
                  </span>
                </span>
              </label>
            ) : null}

            {askReplace && link ? (
              <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
                <p>
                  Hay un link de Bold activo por {cop(link.amount)}. Pide al cliente que no lo
                  pague.
                </p>
                <label className="mt-2 flex cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 accent-primary"
                    checked={replaceLinkConfirmed}
                    disabled={busy}
                    onChange={(e) => setReplaceLinkConfirmed(e.target.checked)}
                  />
                  <span>Confirmo que quiero reemplazar el link</span>
                </label>
              </div>
            ) : null}

            <div
              aria-live="polite"
              aria-atomic="true"
              className="rounded-2xl bg-secondary/60 px-4 py-3"
            >
              <p className="text-xs uppercase tracking-wider text-muted-foreground">
                Total a cobrar
              </p>
              <p className="font-display text-2xl font-bold tabular-nums text-primary">
                {cop(method?.total ?? data.current.total)}
              </p>
              {change ? <p className="text-sm font-medium tabular-nums">{change}</p> : null}
              {method && method.surcharge > 0 ? (
                <p className="text-xs text-muted-foreground tabular-nums">
                  Incluye {cop(method.surcharge)} de servicios tecnológicos.
                </p>
              ) : null}
              {method && method.vat_amount > 0 ? (
                <p className="text-xs text-muted-foreground tabular-nums">
                  IVA: {cop(method.vat_amount)}
                </p>
              ) : null}
            </div>

            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-11 rounded-xl"
                disabled={busy}
                onClick={onClose}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                className="h-11 rounded-xl"
                disabled={busy || preview.isFetching}
              >
                {busy ? "Registrando…" : "Registrar cobro"}
              </Button>
            </div>
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
