import { pageTitle } from "@/lib/page-title";
import { useEffect, useRef, useState } from "react";
import { createFileRoute, useRouteContext } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { DollarSign, TrendingUp, Receipt, Sparkles, FileText } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { AppShell } from "@/components/app-shell";
import { StatCard, SectionCard, Empty, StatusPill } from "@/components/ui-kit";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { VentasCaja } from "@/components/ventas-caja";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { openSaleEvidence } from "@/lib/api";
import { EvidencePreview } from "@/components/evidence-preview";
import { RegisterPaymentDialog } from "@/components/register-payment-dialog";
import { canRegisterSalePayment } from "@/lib/register-payment";
import {
  salesQuery,
  panelServicesQuery,
  getSale,
  openSaleInvoice,
  getLocations,
} from "@/lib/spa-queries";
import { cop, dayKey, salePaymentMeta, shortDate } from "@/lib/format";
import { loadErrorMessage } from "@/lib/load-error";
import { vatRowLabel } from "@/lib/vat";
import { requirePathAccess } from "@/lib/route-access";
import { isActiveSale, permissionsFor } from "@/lib/roles";
import { WorkingLocationBar } from "@/components/working-location-bar";
import {
  pickWorkingLocation,
  readWorkingLocationId,
  writeWorkingLocationId,
} from "@/lib/working-location";

export const Route = createFileRoute("/_authenticated/panel/ventas")({
  beforeLoad: requirePathAccess("/panel/ventas"),
  head: () => ({
    meta: [
      { title: pageTitle("Ventas") },
      {
        name: "description",
        content: "Venta rápida de mostrador e historial de ventas.",
      },
      { property: "og:title", content: pageTitle("Ventas") },
      { property: "og:description", content: "Módulo de ventas del spa." },
    ],
  }),
  component: Ventas,
});

function Ventas() {
  const { user } = useRouteContext({ from: "/_authenticated" });
  const perms = permissionsFor(user?.role);
  const canSeeAnalytics = perms.canViewSalesAnalytics;
  const qc = useQueryClient();
  const locationsQ = useQuery({ queryKey: ["locations"], queryFn: getLocations });
  const activeLocations = (locationsQ.data?.items ?? []).filter((x) => x.active);
  const [workingLocationId, setWorkingLocationId] = useState("");
  useEffect(() => {
    const active = (locationsQ.data?.items ?? []).filter((x) => x.active);
    const picked = pickWorkingLocation(active, readWorkingLocationId());
    if (!picked) return;
    setWorkingLocationId((prev) => {
      const next = active.some((x) => x.id === prev) ? prev : picked.id;
      writeWorkingLocationId(next);
      return next;
    });
  }, [locationsQ.data]);
  const workingLocation = pickWorkingLocation(activeLocations, workingLocationId);
  const locationId = workingLocation?.id || "";
  const sales = useQuery(salesQuery);
  const services = useQuery(panelServicesQuery);
  const [detailSaleId, setDetailSaleId] = useState<string | null>(null);
  const saleDetailQ = useQuery({
    queryKey: ["sale", detailSaleId],
    queryFn: () => getSale(detailSaleId!),
    enabled: Boolean(detailSaleId),
  });
  const saleDetail = saleDetailQ.data;
  const [payAppointmentId, setPayAppointmentId] = useState<string | null>(null);
  const returnFocusRef = useRef(false);
  const payButtonRef = useRef<HTMLButtonElement>(null);
  const pdfButtonRef = useRef<HTMLButtonElement>(null);

  const all = (sales.data ?? []).filter((s) => isActiveSale(s.status));
  const today = dayKey(new Date());
  const todayTotal = all
    .filter((s) => dayKey(new Date(s.sold_at)) === today)
    .reduce((a, s) => a + Number(s.total), 0);
  const monthTotal = all
    .filter((s) => new Date(s.sold_at).getMonth() === new Date().getMonth())
    .reduce((a, s) => a + Number(s.total), 0);
  const avg = all.length ? all.reduce((a, s) => a + Number(s.total), 0) / all.length : 0;

  const chart = Array.from({ length: 7 }).map((_, idx) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - idx));
    const key = dayKey(d);
    return {
      day: shortDate(d.toISOString()),
      total: all
        .filter((s) => dayKey(new Date(s.sold_at)) === key)
        .reduce((a, s) => a + Number(s.total), 0),
    };
  });

  return (
    <AppShell
      title="Ventas"
      subtitle="Caja de pendientes e historial."
    >
      <WorkingLocationBar
        location={workingLocation}
        locations={activeLocations}
        noun="Ventas"
        onChange={(id) => {
          writeWorkingLocationId(id);
          setWorkingLocationId(id);
        }}
      />
      {canSeeAnalytics ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            icon={DollarSign}
            label="Ventas del día"
            value={sales.isSuccess ? cop(todayTotal) : "—"}
            tone="accent"
          />
          <StatCard
            icon={TrendingUp}
            label="Ventas del mes"
            value={sales.isSuccess ? cop(monthTotal) : "—"}
            tone="primary"
          />
          <StatCard icon={Receipt} label="Ticket promedio" value={sales.isSuccess ? cop(avg) : "—"} tone="gold" />
          <StatCard
            icon={Sparkles}
            label="Servicios más vendidos"
            value={(services.data ?? [])[0]?.name ?? "—"}
            tone="mint"
          />
        </div>
      ) : null}

      <Tabs defaultValue="caja" className="mt-6">
        <TabsList className="rounded-xl">
          <TabsTrigger value="caja" className="rounded-lg">
            Caja
          </TabsTrigger>
          <TabsTrigger value="historial" className="rounded-lg">
            Historial
          </TabsTrigger>
          {canSeeAnalytics ? (
            <TabsTrigger value="facturacion" className="rounded-lg">
              Semana
            </TabsTrigger>
          ) : null}
        </TabsList>

        <TabsContent value="caja" className="mt-5 space-y-5">
          <VentasCaja user={user} locationId={locationId} isAdmin={perms.isAdmin} />
        </TabsContent>

            <TabsContent value="historial" className="mt-5">
              <SectionCard title="Historial de ventas">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs uppercase tracking-wider text-muted-foreground">
                        <th className="py-3 font-semibold">Fecha</th>
                        <th className="py-3 font-semibold">Origen</th>
                        <th className="py-3 font-semibold">Cliente</th>
                        <th className="py-3 font-semibold">Vendedor</th>
                        <th className="py-3 font-semibold">Método</th>
                        <th className="py-3 font-semibold">Cobro</th>
                        <th className="py-3 text-right font-semibold">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {all.map((s) => {
                        const payMeta = salePaymentMeta(s);
                        return (
                          <tr
                            key={s.id}
                            className="cursor-pointer border-b border-border/60 last:border-0 hover:bg-secondary/40"
                            onClick={() => setDetailSaleId(s.id)}
                          >
                            <td className="py-3 text-muted-foreground">
                              <button
                                type="button"
                                className="underline-offset-2 hover:underline"
                                onClick={() => setDetailSaleId(s.id)}
                                aria-label={`Abrir venta de ${s.owners?.full_name ?? "cliente"} del ${shortDate(s.sold_at)}, ${cop(s.total)}`}
                              >
                                {shortDate(s.sold_at)}
                              </button>
                            </td>
                            <td className="py-3 text-muted-foreground">
                              {s.source === "cita"
                                ? s.service_name
                                  ? `Spa · Servicio${s.pet_name ? ` · ${s.pet_name}` : ""}`
                                  : "Spa · Servicio"
                                : s.source === "hotel"
                                  ? "Hotel"
                                  : s.source === "veterinary" || s.source === "veterinaria"
                                    ? "Veterinaria"
                                    : "Spa · Mostrador"}
                            </td>
                            <td className="py-3 font-medium text-foreground">
                              {s.owners?.full_name ?? "—"}
                            </td>
                            <td className="py-3 text-muted-foreground">
                              {s.staff?.full_name ?? "—"}
                            </td>
                            <td className="py-3 text-muted-foreground">
                              {s.payment_method_label || s.payment_method}
                            </td>
                            <td className="py-3">
                              <StatusPill
                                label={payMeta.label}
                                className={payMeta.className}
                                hint={payMeta.hint}
                              />
                            </td>
                            <td className="py-3 text-right font-semibold text-accent">
                              {cop(s.total)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {sales.isPending ? (
                  <p role="status" className="py-4 text-sm text-muted-foreground">
                    Cargando ventas.
                  </p>
                ) : sales.isError ? (
                  <Empty message={loadErrorMessage(sales.error)} />
                ) : !all.length ? (
                  <Empty message="Sin ventas registradas." />
                ) : null}
              </SectionCard>
            </TabsContent>

            {canSeeAnalytics ? (
            <TabsContent value="facturacion" className="mt-5">
              <SectionCard title="Ventas de la semana">
                <div className="h-[280px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chart} margin={{ left: -12, right: 8, top: 8 }}>
                      <CartesianGrid
                        strokeDasharray="4 6"
                        stroke="var(--border)"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="day"
                        tickLine={false}
                        axisLine={false}
                        fontSize={12}
                        stroke="var(--muted-foreground)"
                      />
                      <YAxis
                        tickLine={false}
                        axisLine={false}
                        fontSize={11}
                        stroke="var(--muted-foreground)"
                        tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`}
                      />
                      <Tooltip
                        cursor={{ fill: "var(--muted)" }}
                        formatter={(v) => cop(Number(v))}
                        contentStyle={{
                          borderRadius: 14,
                          border: "1px solid var(--border)",
                          background: "var(--card)",
                          fontSize: 12,
                        }}
                      />
                      <Bar
                        dataKey="total"
                        fill="var(--chart-1)"
                        radius={[10, 10, 0, 0]}
                        barSize={34}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </SectionCard>
            </TabsContent>
            ) : null}
      </Tabs>

      <RegisterPaymentDialog
        appointmentId={payAppointmentId}
        canShareWhatsApp={perms.isAdmin}
        onRegistered={() => {
          for (const key of ["sales", "sale", "appointments", "finance"]) {
            void qc.invalidateQueries({ queryKey: [key] });
          }
        }}
        onClose={() => {
          returnFocusRef.current = true;
          setPayAppointmentId(null);
        }}
      />

      <Dialog
        open={Boolean(detailSaleId) && !payAppointmentId}
        onOpenChange={(o) => !o && setDetailSaleId(null)}
      >
        <DialogContent
          className="max-h-[90vh] max-w-2xl overflow-y-auto rounded-3xl"
          onOpenAutoFocus={(e) => {
            if (!returnFocusRef.current) return;
            returnFocusRef.current = false;
            const target = payButtonRef.current ?? pdfButtonRef.current;
            if (!target) return;
            e.preventDefault();
            target.focus();
          }}
        >
          <DialogTitle className="font-display text-xl font-bold text-primary">Detalle de venta</DialogTitle>
          {saleDetailQ.isLoading ? (
            <p className="mt-3 text-sm text-muted-foreground">Cargando líneas…</p>
          ) : saleDetailQ.isError ? (
            <p className="mt-3 text-sm text-destructive">
              {saleDetailQ.error instanceof Error
                ? saleDetailQ.error.message
                : "No se pudo cargar esta venta."}
            </p>
          ) : saleDetail ? (
            <div className="mt-4 space-y-4">
              <div className="grid gap-1 text-sm">
                <p>
                  <span className="text-muted-foreground">Fecha · </span>
                  {shortDate(saleDetail.sold_at)}
                </p>
                <p>
                  <span className="text-muted-foreground">Módulo · </span>
                  {saleDetail.source === "cita"
                    ? `Spa · Servicio${saleDetail.pet_name ? ` · ${saleDetail.pet_name}` : ""}`
                    : saleDetail.source === "hotel"
                      ? "Hotel"
                      : saleDetail.source === "veterinary" || saleDetail.source === "veterinaria"
                        ? "Veterinaria"
                        : "Spa · Mostrador"}
                </p>
                <p>
                  <span className="text-muted-foreground">Cliente · </span>
                  {saleDetail.owners?.full_name ?? "—"}
                </p>
                {saleDetail.service_name ? (
                  <p>
                    <span className="text-muted-foreground">Servicio · </span>
                    {saleDetail.service_name}
                  </p>
                ) : null}
                <p>
                  <span className="text-muted-foreground">Pago · </span>
                  {saleDetail.payment_method_label || saleDetail.payment_method}
                </p>
                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground">Cobro · </span>
                  <StatusPill
                    label={salePaymentMeta(saleDetail).label}
                    className={salePaymentMeta(saleDetail).className}
                    hint={salePaymentMeta(saleDetail).hint}
                  />
                </div>
                {saleDetail.invoice_number ? (
                  <p>
                    <span className="text-muted-foreground">Comprobante · </span>
                    {saleDetail.invoice_number}
                  </p>
                ) : null}
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-wider text-muted-foreground">
                    <th className="py-2 font-semibold">Ítem</th>
                    <th className="py-2 text-right font-semibold">Cant.</th>
                    <th className="py-2 text-right font-semibold">Unitario</th>
                    <th className="py-2 text-right font-semibold">Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {(saleDetail.items ?? []).map((it) => (
                    <tr key={it.id} className="border-b border-border/50 last:border-0">
                      <td className="py-2">{it.description}</td>
                      <td className="py-2 text-right tabular-nums">{it.quantity}</td>
                      <td className="py-2 text-right">{cop(it.unit_price)}</td>
                      <td className="py-2 text-right font-medium">
                        {cop(Number(it.quantity) * Number(it.unit_price))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <dl className="space-y-1 text-right text-muted-foreground tabular-nums">
                {Number(saleDetail.discount ?? 0) > 0 ? (
                  <div>
                    <dt className="inline">Descuento </dt>
                    <dd className="inline">−{cop(Number(saleDetail.discount))}</dd>
                  </div>
                ) : null}
                {Number(saleDetail.payment_client_surcharge ?? 0) > 0 ? (
                  <div>
                    <dt className="inline">Cargo al cliente (canales) </dt>
                    <dd className="inline">{cop(Number(saleDetail.payment_client_surcharge))}</dd>
                  </div>
                ) : null}
                {Number(saleDetail.vat_amount ?? 0) > 0 ? (
                  <div>
                    <dt className="inline">
                      {vatRowLabel({
                        rate: saleDetail.vat_rate == null ? null : Number(saleDetail.vat_rate),
                        included: saleDetail.prices_include_vat === true,
                      })}{" "}
                    </dt>
                    <dd className="inline">{cop(Number(saleDetail.vat_amount))}</dd>
                  </div>
                ) : null}
              </dl>
              <p className="text-right text-base font-semibold text-accent">
                Total {cop(saleDetail.total)}
              </p>
              {saleDetail.payment_evidence_url ? (
                <EvidencePreview
                  key={saleDetail.id}
                  label="Ver comprobante"
                  load={() => openSaleEvidence(saleDetail.id, saleDetail.payment_evidence_url!)}
                />
              ) : null}
              {canRegisterSalePayment(saleDetail) ? (
                <Button
                  ref={payButtonRef}
                  type="button"
                  className="rounded-xl"
                  onClick={() => setPayAppointmentId(saleDetail.appointment_id ?? null)}
                >
                  Registrar cobro
                </Button>
              ) : null}
              {saleDetail.has_invoice ? (
                <div className="flex flex-wrap gap-2">
                  <Button
                    ref={pdfButtonRef}
                    type="button"
                    variant="outline"
                    className="rounded-xl"
                    onClick={() => {
                      void openSaleInvoice(saleDetail.id, "view").catch((e) =>
                        toast.error(e instanceof Error ? e.message : "No se pudo abrir el PDF"),
                      );
                    }}
                  >
                    <FileText className="mr-2 h-4 w-4" /> Ver PDF
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="rounded-xl"
                    onClick={() => {
                      void openSaleInvoice(saleDetail.id, "download").catch((e) =>
                        toast.error(e instanceof Error ? e.message : "No se pudo descargar el PDF"),
                      );
                    }}
                  >
                    Descargar
                  </Button>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  {saleDetail.source === "cita"
                    ? "Esta venta de cita no tiene comprobante PDF."
                    : "La venta de mostrador no genera comprobante PDF; el detalle de ítems está arriba."}
                </p>
              )}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
