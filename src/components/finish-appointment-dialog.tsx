import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Minus, Plus, Search, Trash2, FileText, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  completeAppointment,
  listAppointmentExtras,
  inventoryShopQuery,
  inventoryQuery,
  inventoryShopAtLocationQuery,
  inventoryAtLocationQuery,
  paymentMethodsQuery,
  getLoyaltyCustomer,
  getBusinessSettings,
  validatePromotion,
  type Appointment,
  type PromoValidate,
} from "@/lib/spa-queries";
import { CouponApplyFields } from "@/components/coupon-apply-fields";
import { MaterialEstimatePanel } from "@/components/material-estimate-panel";
import { ApiError, uploadPaymentEvidence } from "@/lib/api";
import { cop, time } from "@/lib/format";
import { PaymentMethodFields } from "@/components/payment-method-fields";
import { appointmentProductCatalog } from "@/lib/appointment-extras-catalog";
import type { BoldChannel } from "@/lib/bold-payment-message";
import { isBoldPaymentMethod } from "@/lib/bold-payment-message";
import { paymentChargeBreakdown, TECH_SERVICES_LABEL } from "@/lib/payment-fee";
import { ChargeSummaryLine } from "@/components/charge-summary-line";
import { vatConfigFromSettings, vatRowLabel } from "@/lib/vat";

type CatalogItem = {
  id: string;
  name: string;
  category: string;
  unit_price: number;
};

type Line = {
  key: string;
  name: string;
  unit_price: number;
  quantity: number;
  fromCatalog: boolean;
};

type Props = {
  appointment: Appointment | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
  initialCouponCode?: string | null;
};

function newKey() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function FinishAppointmentDialog({
  appointment,
  open,
  onOpenChange,
  onDone,
  initialCouponCode,
}: Props) {
  const [includeService, setIncludeService] = useState(true);
  const [servicePrice, setServicePrice] = useState("");
  const [query, setQuery] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [customPrice, setCustomPrice] = useState("");
  const [saving, setSaving] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState("");
  const [evidenceUrl, setEvidenceUrl] = useState("");
  const [boldChannel, setBoldChannel] = useState<BoldChannel>("device");
  const [markPaid, setMarkPaid] = useState(true);
  const [promo, setPromo] = useState<PromoValidate | null>(null);
  const [autoPromo, setAutoPromo] = useState<PromoValidate | null>(null);
  const [priceHint, setPriceHint] = useState<{
    price_min?: number;
    price_max?: number;
  } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const stockLocationId = appointment?.location_id || "";
  const shop = useQuery({
    ...(stockLocationId ? inventoryShopAtLocationQuery(stockLocationId) : inventoryShopQuery),
    enabled: open,
  });
  const inventoryAll = useQuery({
    ...(stockLocationId ? inventoryAtLocationQuery(stockLocationId) : inventoryQuery),
    enabled: open,
  });
  const payMethods = useQuery({ ...paymentMethodsQuery, enabled: open });
  const business = useQuery({
    queryKey: ["business-settings"],
    queryFn: getBusinessSettings,
    enabled: open,
  });
  const ownerId = appointment?.pets?.owners?.id ?? appointment?.pets?.owner_id ?? null;
  const loyalty = useQuery({
    queryKey: ["loyalty-customer", ownerId],
    queryFn: () => getLoyaltyCustomer(ownerId!),
    enabled: open && !!ownerId,
  });
  const catalog = useMemo(
    () => appointmentProductCatalog(inventoryAll.data ?? [], shop.data ?? []),
    [shop.data, inventoryAll.data],
  );

  useEffect(() => {
    if (!open || !appointment?.id) return;
    setIncludeService(true);
    setServicePrice(
      appointment.price != null && Number(appointment.price) > 0
        ? String(Math.round(Number(appointment.price)))
        : "",
    );
    setQuery("");
    setConfirmOpen(false);
    setCustomPrice("");
    setPaymentMethod("");
    setEvidenceUrl("");
    setBoldChannel("device");
    setMarkPaid(true);
    setPromo(null);
    setPriceHint(null);
    let cancelled = false;
    const reloadExtras = async () => {
      try {
        const extras = await listAppointmentExtras(appointment.id);
        if (cancelled) return;
        setLines(
          extras.map((ex) => ({
            key: ex.id,
            name: ex.item_name,
            unit_price: Number(ex.unit_price) || 0,
            quantity: Math.max(1, Number(ex.quantity) || 1),
            fromCatalog: true,
          })),
        );
      } catch {
        if (!cancelled) setLines([]);
      }
    };
    void reloadExtras();
    setTimeout(() => inputRef.current?.focus(), 50);
    return () => {
      cancelled = true;
    };
  }, [open, appointment?.id]);

  const reloadBillableExtras = async () => {
    if (!appointment?.id) return;
    const extras = await listAppointmentExtras(appointment.id);
    setLines(
      extras.map((ex) => ({
        key: ex.id,
        name: ex.item_name,
        unit_price: Number(ex.unit_price) || 0,
        quantity: Math.max(1, Number(ex.quantity) || 1),
        fromCatalog: true,
      })),
    );
  };

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 1) return [] as CatalogItem[];
    const selected = new Set(lines.map((l) => l.name.toLowerCase()));
    return catalog
      .filter(
        (item) =>
          !selected.has(item.name.toLowerCase()) &&
          (item.name.toLowerCase().includes(q) || item.category.toLowerCase().includes(q)),
      )
      .slice(0, 8);
  }, [query, lines, catalog]);

  const showCustomHint =
    query.trim().length >= 2 &&
    !suggestions.some((s) => s.name.toLowerCase() === query.trim().toLowerCase());

  const miscTotal = lines.reduce((sum, l) => sum + l.unit_price * l.quantity, 0);
  const parsedService = Number(servicePrice);
  const serviceTotal =
    includeService && Number.isFinite(parsedService) && parsedService >= 0 ? parsedService : 0;
  const grandTotal = serviceTotal + miscTotal;
  const manualPromo = Boolean(
    promo?.valid && (promo.code || promo.loyalty_reward_id || promo.promotion_id),
  );
  const shownPromo = manualPromo ? promo : autoPromo;
  const discount = shownPromo?.valid ? Number(shownPromo.discount_amount || 0) : 0;
  const netTotal = Math.max(0, grandTotal - discount);
  const selectedPay = (payMethods.data ?? []).find((m) => m.code === paymentMethod);
  const vatConfig = vatConfigFromSettings(business.data);
  const charge = paymentChargeBreakdown(netTotal, selectedPay, vatConfig);

  const isBold = isBoldPaymentMethod(selectedPay);
  const needsEvidenceCheck = Boolean(selectedPay?.require_evidence) && !isBold;

  useEffect(() => {
    if (isBold || needsEvidenceCheck) setMarkPaid(false);
    else setMarkPaid(true);
  }, [isBold, needsEvidenceCheck, boldChannel]);

  useEffect(() => {
    if (!open || !ownerId || grandTotal <= 0 || manualPromo) {
      if (!manualPromo) setAutoPromo(null);
      return;
    }
    let cancel = false;
    const serviceId = appointment?.service_id;
    validatePromotion({
      customer_id: ownerId,
      pet_id: appointment?.pet_id,
      appointment_id: appointment?.id,
      service_ids: serviceId ? [serviceId] : [],
      service_amounts: serviceId && serviceTotal > 0 ? { [serviceId]: serviceTotal } : {},
      store_subtotal: miscTotal,
      subtotal: grandTotal,
    })
      .then((res) => {
        if (!cancel) setAutoPromo(res.valid ? res : null);
      })
      .catch(() => {
        if (!cancel) setAutoPromo(null);
      });
    return () => {
      cancel = true;
    };
  }, [
    open,
    ownerId,
    appointment?.id,
    appointment?.pet_id,
    appointment?.service_id,
    grandTotal,
    serviceTotal,
    miscTotal,
    manualPromo,
  ]);

  const addCatalogItem = (item: CatalogItem) => {
    setLines((prev) => [
      ...prev,
      {
        key: newKey(),
        name: item.name,
        unit_price: item.unit_price,
        quantity: 1,
        fromCatalog: true,
      },
    ]);
    setQuery("");
    setCustomPrice("");
  };

  const addCustomItem = () => {
    const name = query.trim();
    if (!name) return;
    const price = Number(customPrice);
    if (!Number.isFinite(price) || price < 0) {
      toast.error("Indicá un precio válido para el artículo");
      return;
    }
    setLines((prev) => [
      ...prev,
      { key: newKey(), name, unit_price: price, quantity: 1, fromCatalog: false },
    ]);
    setQuery("");
    setCustomPrice("");
  };

  const setQty = (key: string, quantity: number) => {
    setLines((prev) =>
      prev
        .map((l) => (l.key === key ? { ...l, quantity: Math.max(1, quantity) } : l))
        .filter((l) => l.quantity > 0),
    );
  };

  const removeLine = (key: string) => setLines((prev) => prev.filter((l) => l.key !== key));

  const requestFinalize = () => {
    if (!includeService && lines.length === 0) {
      toast.error("Confirmá el servicio o agregá al menos un artículo");
      return;
    }
    if (includeService) {
      const n = Number(servicePrice);
      if (!Number.isFinite(n) || n < 0 || servicePrice.trim() === "") {
        toast.error("Indicá el valor cobrado del servicio (según apreciación)");
        return;
      }
    }
    if (!paymentMethod) {
      toast.error("Indicá el medio de pago");
      return;
    }
    const selected = (payMethods.data ?? []).find((m) => m.code === paymentMethod);
    if (selected?.require_evidence && !evidenceUrl) {
      toast.error(`${selected.label} requiere foto de evidencia del pago`);
      return;
    }
    setConfirmOpen(true);
  };

  const doFinalize = async () => {
    if (!appointment) return;
    setSaving(true);
    try {
      const res = await completeAppointment(appointment.id, {
        include_service: includeService,
        ...(includeService ? { service_price: Number(servicePrice) } : {}),
        lines: lines.map((l) => ({
          name: l.name,
          quantity: l.quantity,
          unit_price: l.unit_price,
        })),
        payment_method: paymentMethod,
        payment_status:
          isBold && boldChannel === "whatsapp" ? "pendiente" : markPaid ? "pagado" : "pendiente",
        ...(isBold ? { bold_channel: boldChannel === "whatsapp" ? "link" : "device" } : {}),
        ...(isBold && boldChannel === "device" && markPaid ? { bold_payment_confirmed: true } : {}),
        ...(evidenceUrl ? { payment_evidence_url: evidenceUrl } : {}),
        ...(promo?.valid && promo.code ? { coupon_code: promo.code } : {}),
        ...(promo?.valid && promo.loyalty_reward_id
          ? { loyalty_reward_id: promo.loyalty_reward_id }
          : {}),
        ...(promo?.valid && promo.promotion_id && !promo.code
          ? { promotion_id: promo.promotion_id }
          : {}),
      });
      const emailed = (res.email_notifications ?? []).filter((n) => n.sent).length;
      const targets = (res.email_notifications ?? []).filter((n) => n.email).length;
      const marginBit =
        res.contribution_margin != null
          ? ` · margen ${cop(res.contribution_margin)} (insumos ${cop(res.materials_cost ?? 0)} + groomer ${cop(res.labor_cost ?? 0)})`
          : "";
      const payBit =
        res.invoice_send_reason !== "pendiente_pago" ? " · cobro validado" : "";
      if (res.invoice_send_reason === "pendiente_pago") {
        toast.success(
          `Servicio cerrado · pendiente de cobro · comprobante ${res.invoice_number} registrada en Ventas. El comprobante se enviará cuando registres el cobro.${marginBit}`,
        );
      } else if (res.email_queued) {
        toast.success(
          `Servicio cerrado${payBit} · comprobante ${res.invoice_number}. Quedó registrada en Ventas. El correo se envía en segundo plano.${marginBit}`,
        );
      } else if (emailed > 0) {
        toast.success(
          `Servicio cerrado${payBit} · comprobante ${res.invoice_number} enviada a ${emailed} dueño(s) · registrada en Ventas${marginBit}`,
        );
      } else if (!res.smtp_configured && targets > 0) {
        toast.warning(
          `Servicio cerrado${payBit} · comprobante ${res.invoice_number} generada, pero SMTP no está configurado: el correo NO se envió. PDF en logs/invoices/`,
        );
      } else if (targets > 0) {
        toast.warning(
          `Servicio cerrado${payBit} · comprobante ${res.invoice_number} generada, pero Google rechazó el SMTP (App Password). PDF en logs/invoices/`,
        );
      } else {
        toast.success(
          `Servicio cerrado${payBit} · comprobante ${res.invoice_number} (dueños sin email) · registrada en Ventas${marginBit}`,
        );
      }
      setConfirmOpen(false);
      onOpenChange(false);
      onDone();
    } catch (e) {
      // Otros 409 (p. ej. monto del link Bold distinto) dejan la cita abierta: mostrar el motivo.
      if (e instanceof ApiError && e.status === 409 && e.message === "La cita ya está finalizada") {
        toast.success("El servicio ya estaba cerrado. Recargá la agenda.");
        setConfirmOpen(false);
        onOpenChange(false);
        onDone();
      } else {
        const msg =
          e instanceof Error && e.message.trim()
            ? e.message
            : "No se pudo finalizar el servicio. Revisá la agenda o reintentá.";
        toast.error(msg);
      }
    } finally {
      setSaving(false);
    }
  };

  if (!appointment) return null;

  return (
    <>
      <Dialog open={open && !confirmOpen} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[92vh] w-[calc(100vw-1.5rem)] max-w-2xl overflow-y-auto rounded-3xl border-border/80 p-0 shadow-lift">
          <div className="bg-gradient-to-br from-primary/12 via-blush/40 to-background px-6 pb-4 pt-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary/80">
              Cierre de servicio
            </p>
            <h3 className="mt-1 font-display text-2xl font-bold text-primary">
              {appointment.pets?.name ?? "Mascota"}
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {appointment.services?.name ?? "Servicio"} · {time(appointment.starts_at)}
              {appointment.pets?.owners?.full_name ? ` · ${appointment.pets.owners.full_name}` : ""}
            </p>
          </div>

          <div className="space-y-5 px-6 py-5">
            <div className="space-y-2">
              <label className="flex cursor-pointer flex-col gap-3 rounded-2xl border border-border bg-card px-4 py-3 text-sm shadow-soft sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-primary"
                    checked={includeService}
                    onChange={(e) => setIncludeService(e.target.checked)}
                  />
                  <span className="min-w-0 flex-1">
                    Incluir servicio en el comprobante
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {appointment.services?.name ?? "Servicio prestado"}
                    </span>
                  </span>
                </div>
                <Input
                  type="number"
                  min={0}
                  step={1000}
                  disabled={!includeService}
                  className="h-10 w-full rounded-xl sm:w-36"
                  placeholder="Cobrado $"
                  value={servicePrice}
                  onChange={(e) => setServicePrice(e.target.value)}
                />
              </label>
              {priceHint?.price_min != null ? (
                <p className="px-1 text-xs text-muted-foreground">
                  Referencia {cop(priceHint.price_min)}
                  {priceHint.price_max != null && priceHint.price_max !== priceHint.price_min
                    ? ` – ${cop(priceHint.price_max)}`
                    : ""}
                </p>
              ) : null}
            </div>

            {appointment.service_id && appointment.pet_id ? (
              <MaterialEstimatePanel
                appointmentId={appointment.id}
                serviceId={appointment.service_id}
                petId={appointment.pet_id}
                mode="checkout"
                checkoutPart="addons"
                onBillableChange={() => void reloadBillableExtras()}
                onPriceHint={setPriceHint}
              />
            ) : null}

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Productos
              </p>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  ref={inputRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && suggestions[0]) {
                      e.preventDefault();
                      addCatalogItem(suggestions[0]);
                    }
                  }}
                  placeholder="Buscar producto o escribir uno nuevo…"
                  className="h-12 rounded-2xl border-border/80 bg-card pl-10 shadow-soft"
                />
              </div>

              {suggestions.length > 0 ? (
                <ul className="mt-2 overflow-hidden rounded-2xl border border-border bg-card shadow-lift">
                  {suggestions.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm transition-colors hover:bg-secondary/60"
                        onClick={() => addCatalogItem(item)}
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{item.name}</span>
                          <span className="text-[11px] text-muted-foreground">{item.category}</span>
                        </span>
                        <span className="shrink-0 text-xs font-medium text-accent">
                          {cop(item.unit_price)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}

              {showCustomHint ? (
                <div className="mt-2 flex flex-wrap items-end gap-2 rounded-2xl border border-dashed border-border bg-secondary/30 p-3">
                  <div className="min-w-[140px] flex-1">
                    <p className="mb-1 text-[11px] text-muted-foreground">Artículo libre</p>
                    <p className="truncate text-sm font-medium">{query.trim()}</p>
                  </div>
                  <Input
                    type="number"
                    min={0}
                    placeholder="Precio"
                    className="h-10 w-28 rounded-xl"
                    value={customPrice}
                    onChange={(e) => setCustomPrice(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addCustomItem();
                      }
                    }}
                  />
                  <Button type="button" className="h-10 rounded-xl" onClick={addCustomItem}>
                    Agregar
                  </Button>
                </div>
              ) : null}

              {lines.length === 0 ? (
                <p className="mt-3 rounded-2xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                  Sin productos en el comprobante. Buscá arriba para agregar.
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {lines.map((line) => (
                    <li
                      key={line.key}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border border-border bg-card px-3 py-2.5 shadow-soft"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{line.name}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {cop(line.unit_price)} c/u · {cop(line.unit_price * line.quantity)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="h-8 w-8 rounded-lg"
                          onClick={() => setQty(line.key, line.quantity - 1)}
                          disabled={line.quantity <= 1}
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </Button>
                        <span className="w-8 text-center text-sm font-semibold">
                          {line.quantity}
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="h-8 w-8 rounded-lg"
                          onClick={() => setQty(line.key, line.quantity + 1)}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 rounded-lg text-destructive hover:bg-destructive/10"
                          onClick={() => removeLine(line.key)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <PaymentMethodFields
              uploadEvidence={async (file) =>
                (await uploadPaymentEvidence(appointment.id, file)).key
              }
              methods={payMethods.data ?? []}
              methodCode={paymentMethod}
              onMethodChange={(code) => {
                setPaymentMethod(code);
                setBoldChannel("device");
              }}
              evidenceUrl={evidenceUrl}
              onEvidenceUrl={setEvidenceUrl}
              baseTotal={netTotal}
              vat={vatConfig}
              disabled={business.isPending}
              boldChannel={boldChannel}
              onBoldChannelChange={setBoldChannel}
              boldContext={{
                petName: appointment.pets?.name,
                serviceName: appointment.services?.name,
                ownerName: appointment.pets?.owners?.full_name,
                ownerPhone: appointment.pets?.owners?.phone,
                ownerWhatsapp: appointment.pets?.owners?.whatsapp,
                ownerPiiMasked: appointment.pets?.owners?.pii_masked,
                tradeName: business.data?.trade_name || "Spa Kira",
                appointmentId: appointment.id,
              }}
              onBoldPaid={() => setMarkPaid(true)}
            />

            {needsEvidenceCheck ? (
              <p className="rounded-xl border border-border px-4 py-3 text-sm text-muted-foreground">
                Queda por cobrar hasta validar el comprobante de {selectedPay?.label}. Después se
                registra desde la cita con «Registrar cobro». El comprobante se enviará cuando registres
                el cobro.
              </p>
            ) : isBold && boldChannel === "whatsapp" ? (
              <p className="rounded-xl border border-border px-4 py-3 text-sm text-muted-foreground">
                Al cerrar, el sistema consulta Bold. Si todavía no pagó, la cita queda por cobrar.
              </p>
            ) : (
              <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-border px-4 py-3 text-sm">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-primary"
                  checked={markPaid}
                  onChange={(e) => setMarkPaid(e.target.checked)}
                />
                <span>
                  {isBold ? "Confirmación de pago validada" : "Pagado en mostrador"}
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {isBold
                      ? markPaid
                        ? "Queda pagado y registrado a tu nombre en la auditoría."
                        : "Al activar la casilla confirmas que el datáfono aprobó la operación."
                      : markPaid
                        ? "El comprobante queda como pagado; la mascota puede retirarse."
                        : "Queda por cobrar. El comprobante se enviará cuando registres el cobro."}
                  </span>
                </span>
              </label>
            )}

            <CouponApplyFields
              subtotal={grandTotal}
              customerId={ownerId}
              petId={appointment.pet_id}
              serviceIds={appointment.service_id ? [appointment.service_id] : []}
              value={promo}
              onChange={setPromo}
              rewards={loyalty.data?.available ?? []}
              initialCode={initialCouponCode}
            />

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              <div>
                <p className="text-xs text-muted-foreground">Total a cobrar</p>
                <p className="font-display text-xl font-bold tabular-nums text-primary">
                  {cop(charge.amountDue)}
                </p>
                <ChargeSummaryLine charge={charge} />

                {discount > 0 ? (
                  <p className="text-xs text-muted-foreground tabular-nums">
                    Descuento −{cop(discount)}
                    {shownPromo?.name ? ` · ${shownPromo.name}` : ""}
                    {shownPromo?.applies_to === "services" ? " · solo el servicio" : ""}
                    {shownPromo?.applies_to === "store" ? " · solo cosas sueltas" : ""}
                    {shownPromo?.applies_to === "both" ? " · servicio y cosas sueltas" : ""}
                  </p>
                ) : null}
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  className="rounded-xl"
                  onClick={() => onOpenChange(false)}
                >
                  Cancelar
                </Button>
                <Button
                  className="rounded-xl"
                  disabled={business.isPending}
                  onClick={requestFinalize}
                >
                  {business.isPending ? "Calculando…" : "Finalizar servicio"}
                </Button>
              </div>
            </div>

            {appointment.service_id && appointment.pet_id ? (
              <MaterialEstimatePanel
                appointmentId={appointment.id}
                serviceId={appointment.service_id}
                petId={appointment.pet_id}
                mode="checkout"
                checkoutPart="supplies"
              />
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-w-md rounded-3xl p-6">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-primary/10 text-primary">
            <FileText className="h-7 w-7" />
          </div>
          <h3 className="mt-4 text-center font-display text-xl font-bold text-primary">
            ¿Confirmas el cierre?
          </h3>
          <p className="mt-2 text-center text-sm text-muted-foreground">
            Se marcará el servicio como finalizado y se registrará el comprobante{" "}
            <span className="font-medium text-foreground">{cop(charge.amountDue)}</span>.{" "}
            {isBold && boldChannel === "whatsapp"
              ? "Si Bold no confirma el pago, el comprobante se enviará cuando registres el cobro."
              : markPaid
                ? `Se enviará a los dueños de ${appointment.pets?.name ?? "la mascota"}.`
                : "El comprobante se enviará cuando registres el cobro."}
          </p>
          <ul className="mt-4 space-y-1.5 rounded-2xl bg-secondary/50 px-4 py-3 text-sm">
            {includeService ? (
              <li className="flex justify-between gap-2">
                <span className="truncate text-muted-foreground">
                  {appointment.services?.name ?? "Servicio"}
                </span>
                <span className="tabular-nums">{cop(serviceTotal)}</span>
              </li>
            ) : null}
            {lines.map((l) => (
              <li key={l.key} className="flex justify-between gap-2">
                <span className="truncate text-muted-foreground">
                  {l.quantity}× {l.name}
                </span>
                <span className="tabular-nums">{cop(l.unit_price * l.quantity)}</span>
              </li>
            ))}
            {discount > 0 ? (
              <li className="flex justify-between gap-2">
                <span className="truncate text-muted-foreground">
                  {shownPromo?.code
                    ? `Cupón ${shownPromo.code}`
                    : (shownPromo?.name ?? "Descuento")}
                </span>
                <span className="tabular-nums">−{cop(discount)}</span>
              </li>
            ) : null}
            {charge.clientSurcharge > 0 ? (
              <li className="flex justify-between gap-2">
                <span className="truncate text-muted-foreground">{TECH_SERVICES_LABEL}</span>
                <span className="tabular-nums">+{cop(charge.clientSurcharge)}</span>
              </li>
            ) : null}
            {charge.vat.amount > 0 && !charge.vat.included ? (
              <li className="flex justify-between gap-2">
                <span className="truncate text-muted-foreground">{vatRowLabel(charge.vat)}</span>
                <span className="tabular-nums">+{cop(charge.vat.amount)}</span>
              </li>
            ) : null}
            <li className="flex justify-between gap-2 border-t border-border pt-1.5 font-semibold">
              <span>Total a cobrar</span>
              <span className="tabular-nums">{cop(charge.amountDue)}</span>
            </li>
            {charge.vat.amount > 0 && charge.vat.included ? (
              <li className="flex justify-between gap-2 text-xs text-muted-foreground">
                <span className="truncate">{vatRowLabel(charge.vat)}</span>
                <span className="tabular-nums">{cop(charge.vat.amount)}</span>
              </li>
            ) : null}
            <li className="flex justify-between gap-2 pt-1 text-muted-foreground">
              <span>Medio de pago</span>
              <span className="font-medium text-foreground">
                {(payMethods.data ?? []).find((m) => m.code === paymentMethod)?.label ??
                  paymentMethod}
              </span>
            </li>
            <li className="flex justify-between gap-2 pt-1 text-muted-foreground">
              <span>Pago</span>
              <span className="font-medium text-foreground">
                {isBold && boldChannel === "whatsapp"
                  ? "Lo confirma Bold al cerrar; si no pagó, queda por cobrar"
                  : markPaid
                    ? "Pagado"
                    : "Pendiente (por cobrar)"}
              </span>
            </li>
          </ul>
          <div className="mt-5 flex gap-2">
            <Button
              variant="outline"
              className="h-11 flex-1 rounded-xl"
              disabled={saving}
              onClick={() => setConfirmOpen(false)}
            >
              Volver
            </Button>
            <Button
              className="h-11 flex-1 rounded-xl"
              disabled={saving}
              onClick={() => void doFinalize()}
            >
              <Check className="mr-2 h-4 w-4" />
              {saving
                ? "Guardando…"
                : isBold && boldChannel === "whatsapp"
                  ? "Confirmar cierre"
                  : markPaid
                    ? "Confirmar y enviar"
                  : "Confirmar cierre (sin cobro)"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
