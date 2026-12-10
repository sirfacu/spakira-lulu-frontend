import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, getToken, getApiBase } from "@/lib/api";
import {
  createBoldPaymentLink,
  fetchBoldPaymentLink,
  getLocations,
  ownersQuery,
  type PaymentMethod,
} from "@/lib/spa-queries";
import { isBoldPaymentMethod } from "@/lib/bold-payment-message";
import { AppShell } from "@/components/app-shell";
import { Empty } from "@/components/ui-kit";
import { Button } from "@/components/ui/button";

async function uploadHotelEvidence(file: File): Promise<{ key: string; uri: string }> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const body = new FormData();
  body.append("file", file);
  const res = await fetch(`${getApiBase()}/hotel/reception/evidence`, {
    method: "POST",
    headers,
    body,
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const j = (await res.json()) as { detail?: string };
      if (j.detail) detail = typeof j.detail === "string" ? j.detail : JSON.stringify(j.detail);
    } catch {
      /* ignore */
    }
    throw new Error(detail || "No se pudo subir el comprobante");
  }
  return (await res.json()) as { key: string; uri: string };
}

/** Abre comprobante privado con Bearer (la key sola no es URL pública). */
async function openHotelEvidence(key: string): Promise<void> {
  const headers: Record<string, string> = { Accept: "*/*" };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(
    `${getApiBase()}/hotel/reception/evidence?key=${encodeURIComponent(key)}`,
    { headers },
  );
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const j = (await res.json()) as { detail?: string };
      if (j.detail) detail = typeof j.detail === "string" ? j.detail : JSON.stringify(j.detail);
    } catch {
      /* ignore */
    }
    throw new Error(detail || "No se pudo abrir el comprobante");
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  window.open(url, "_blank", "noopener,noreferrer");
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

type OpenItem = {
  sale_id: string;
  total: number;
  pet_name?: string | null;
  payment_method?: string | null;
};

type PendingTicket = {
  id: string;
  total_amount: number;
  payment_method: string;
  payment_evidence_url?: string | null;
  owner_name?: string | null;
  pet_names?: string | null;
};

type Step = 1 | 2 | 3;

function money(n: number) {
  return Number(n || 0).toLocaleString("es-CO");
}

function sourceModuleLabel(_code: string) {
  return "Hotel";
}

export function HotelRecepcion() {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>(1);
  const [ownerQ, setOwnerQ] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [ownerLabel, setOwnerLabel] = useState("");
  const [locationId, setLocationId] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [methodCode, setMethodCode] = useState("efectivo");
  const [evidenceUrl, setEvidenceUrl] = useState("");
  const [boldUrl, setBoldUrl] = useState<string | null>(null);
  const [boldPaid, setBoldPaid] = useState(false);
  const [boldStatus, setBoldStatus] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [evidenceOpenError, setEvidenceOpenError] = useState<string | null>(null);

  const owners = useQuery(ownersQuery);
  const locations = useQuery({ queryKey: ["locations"], queryFn: getLocations });
  const methodsQ = useQuery({
    queryKey: ["payment-methods"],
    queryFn: () => api<PaymentMethod[]>("/payment-methods"),
  });
  const methods = (methodsQ.data ?? []).filter((m) => m.active !== false);
  const locs = locations.data?.items ?? [];
  const activeLocation =
    locationId || locs.find((l) => l.is_primary)?.id || locs[0]?.id || "";

  const ownerHits = useMemo(() => {
    const q = ownerQ.trim().toLowerCase();
    const list = owners.data ?? [];
    if (!q) return list.slice(0, 8);
    return list
      .filter((o) => {
        const name = (o.full_name || "").toLowerCase();
        const email = (o.email || "").toLowerCase();
        return name.includes(q) || email.includes(q) || o.id.toLowerCase().includes(q);
      })
      .slice(0, 12);
  }, [owners.data, ownerQ]);

  const itemsQ = useQuery({
    queryKey: ["hotel-reception-open", ownerId, activeLocation],
    enabled: ownerId.trim().length >= 32 && !!activeLocation,
    queryFn: () => {
      const q = new URLSearchParams({
        owner_id: ownerId.trim(),
        location_id: activeLocation,
      });
      return api<{ items: OpenItem[] }>(`/hotel/reception/open-items?${q}`);
    },
  });
  const items = itemsQ.data?.items ?? [];
  const selectedItems = items.filter((it) => selected.includes(it.sale_id));
  const selectedTotal = selectedItems.reduce((s, it) => s + Number(it.total || 0), 0);

  const pendingQ = useQuery({
    queryKey: ["hotel-reception-pending", activeLocation],
    enabled: !!activeLocation,
    queryFn: () => {
      const q = new URLSearchParams({ location_id: activeLocation });
      return api<{ items: PendingTicket[] }>(
        `/hotel/reception/pending-validation?${q}`,
      );
    },
  });

  const selectedMethod =
    methods.find((m) => m.code === methodCode) ||
    ({ code: methodCode, label: methodCode, require_evidence: false } as PaymentMethod);
  const needsEvidence = Boolean(selectedMethod.require_evidence);
  const isBold = isBoldPaymentMethod(selectedMethod);
  const isCash = methodCode === "efectivo";

  const collect = useMutation({
    mutationFn: () =>
      api<{ status: string; id: string; total_amount: number }>("/hotel/reception/collect", {
        method: "POST",
        body: {
          owner_id: ownerId.trim(),
          location_id: activeLocation,
          sale_ids: selected,
          payment_method: methodCode,
          payment_evidence_url: evidenceUrl || null,
          bold_paid: boldPaid,
        },
      }),
    onSuccess: async () => {
      setSelected([]);
      setEvidenceUrl("");
      setBoldUrl(null);
      setBoldPaid(false);
      setBoldStatus(null);
      setStep(1);
      await qc.invalidateQueries({ queryKey: ["hotel-reception-open"] });
      await qc.invalidateQueries({ queryKey: ["hotel-reception-pending"] });
      await qc.invalidateQueries({ queryKey: ["sales"] });
    },
  });

  const validate = useMutation({
    mutationFn: (ticketId: string) =>
      api(`/hotel/reception/tickets/${encodeURIComponent(ticketId)}/validate`, {
        method: "POST",
        body: {},
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["hotel-reception-pending"] });
      await qc.invalidateQueries({ queryKey: ["sales"] });
    },
  });

  const pickOwner = (id: string, name: string) => {
    setOwnerId(id);
    setOwnerLabel(name);
    setOwnerQ(name);
    setSelected([]);
    setStep(1);
  };

  const clearOwner = () => {
    setOwnerId("");
    setOwnerLabel("");
    setOwnerQ("");
    setSelected([]);
    setStep(1);
  };

  const toggle = (id: string) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const canContinueStep2 = () => {
    if (!selected.length) return false;
    if (isCash) return true;
    if (isBold) return boldPaid;
    if (needsEvidence) return Boolean(evidenceUrl.trim());
    return true;
  };

  const confirmLabel = () => {
    if (isCash) return "Confirmar cobro en mostrador";
    if (isBold && boldPaid) return "Cerrar cobro Bold";
    if (needsEvidence || evidenceUrl) return "Enviar a validación de comprobante";
    return "Confirmar cobro";
  };

  return (
    <AppShell
      title="Recepción"
      subtitle={`${sourceModuleLabel("hotel")} · cobro`}
    >
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="relative min-w-[16rem] flex-1">
          <label className="block text-sm font-medium" htmlFor="hotel-reception-owner">
            Dueño
          </label>
          <input
            id="hotel-reception-owner"
            className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm"
            value={ownerQ}
            onChange={(e) => {
              setOwnerQ(e.target.value);
              if (ownerId) {
                setOwnerId("");
                setOwnerLabel("");
                setSelected([]);
                setStep(1);
              }
            }}
            placeholder="Escribí nombre o correo…"
            autoComplete="off"
          />
          {!ownerId && ownerQ.trim().length > 0 ? (
            <ul
              className="absolute z-10 mt-1 max-h-48 w-full overflow-auto rounded-lg border bg-card shadow-md"
              role="listbox"
            >
              {ownerHits.map((o) => (
                <li key={o.id}>
                  <button
                    type="button"
                    className="w-full px-3 py-2 text-left text-sm hover:bg-muted"
                    onClick={() => pickOwner(o.id, o.full_name || o.email || o.id)}
                  >
                    <span className="font-medium">{o.full_name || "Sin nombre"}</span>
                    {o.email ? (
                      <span className="block text-xs text-muted-foreground">{o.email}</span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {ownerId ? (
            <p className="mt-1 text-xs text-muted-foreground">
              Seleccionado: <span className="font-medium text-foreground">{ownerLabel}</span>{" "}
              <button type="button" className="underline" onClick={clearOwner}>
                Cambiar
              </button>
            </p>
          ) : null}
        </div>
        <label className="block text-sm font-medium">
          Sede
          <select
            className="mt-1 block rounded-lg border bg-background px-3 py-2 text-sm"
            value={activeLocation}
            onChange={(e) => setLocationId(e.target.value)}
          >
            {locs.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {ownerId ? (
        <>
          <div className="mb-3 flex flex-wrap gap-2" aria-label="Progreso cobro">
            {([1, 2, 3] as Step[]).map((s) => (
              <span
                key={s}
                className={
                  s === step
                    ? "rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground"
                    : "rounded-full border px-3 py-1 text-xs font-semibold text-muted-foreground"
                }
              >
                {s === 1 ? "1 Ventas" : s === 2 ? "2 Cómo paga" : "3 Confirmar"}
              </span>
            ))}
          </div>

          {step === 1 ? (
            <section className="space-y-3">
              {itemsQ.isLoading ? (
                <p className="text-sm text-muted-foreground">Cargando…</p>
              ) : !items.length ? (
                <Empty message="No hay ventas hotel pendientes de cobro para este dueño en la sede." />
              ) : (
                <ul className="space-y-2">
                  {items.map((it) => (
                    <li
                      key={it.sale_id}
                      className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3"
                    >
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={selected.includes(it.sale_id)}
                          onChange={() => toggle(it.sale_id)}
                        />
                        <span>
                          {it.pet_name || "Mascota"} · ${money(it.total)}
                          <span className="text-muted-foreground"> · pendiente</span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
              <Button
                type="button"
                disabled={!selected.length}
                className="rounded-xl"
                onClick={() => setStep(2)}
              >
                Continuar · ${money(selectedTotal)}
              </Button>
            </section>
          ) : null}

          {step === 2 ? (
            <section className="max-w-lg space-y-3 rounded-xl border bg-card p-4">
              <p className="text-sm text-muted-foreground">
                {selected.length} venta(s) · ${money(selectedTotal)}
              </p>
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">Medio</legend>
                {(methods.length
                  ? methods
                  : [
                      {
                        code: "efectivo",
                        label: "Efectivo en mostrador",
                        require_evidence: false,
                      },
                      {
                        code: "transferencia",
                        label: "Transferencia / comprobante",
                        require_evidence: true,
                      },
                      { code: "bold", label: "Bold", require_evidence: false },
                    ]
                ).map((m) => (
                  <label
                    key={m.code}
                    className={`flex cursor-pointer gap-2 rounded-lg border p-3 text-sm ${
                      methodCode === m.code ? "border-primary bg-primary/5" : ""
                    }`}
                  >
                    <input
                      type="radio"
                      name="pay"
                      checked={methodCode === m.code}
                      onChange={() => {
                        setMethodCode(m.code);
                        setBoldPaid(false);
                        setBoldStatus(null);
                      }}
                    />
                    <span>
                      <span className="font-medium">{m.label}</span>
                      {m.code === "efectivo" ? (
                        <span className="mt-0.5 block text-xs text-muted-foreground">
                          Solo en mostrador / caja. No es pago remoto.
                        </span>
                      ) : null}
                      {isBoldPaymentMethod(m) ? (
                        <span className="mt-0.5 block text-xs text-muted-foreground">
                          Generá link o cobrá en aparato y consultá si ya pagó.
                        </span>
                      ) : null}
                      {m.require_evidence ? (
                        <span className="mt-0.5 block text-xs text-muted-foreground">
                          Requiere comprobante; luego validación para cerrar.
                        </span>
                      ) : null}
                    </span>
                  </label>
                ))}
              </fieldset>

              {isBold ? (
                <div className="space-y-2 rounded-lg border border-dashed p-3 text-sm">
                  {boldUrl ? (
                    <p className="break-all text-xs text-muted-foreground">{boldUrl}</p>
                  ) : null}
                  {boldStatus ? (
                    <p className="text-xs">
                      Estado:{" "}
                      <strong className={boldPaid ? "text-teal-700" : ""}>
                        {boldPaid ? "PAID" : boldStatus}
                      </strong>
                    </p>
                  ) : null}
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      className="rounded-xl"
                      onClick={async () => {
                        const res = await createBoldPaymentLink({
                          amount: selectedTotal,
                          description: `Hotel · ${ownerLabel}`,
                          sale_id: selected[0],
                        });
                        setBoldUrl(res.url || res.payment_link);
                        setBoldPaid(false);
                        setBoldStatus("PENDIENTE");
                      }}
                    >
                      Generar / copiar link
                    </Button>
                    <Button
                      type="button"
                      className="rounded-xl"
                      disabled={!boldUrl}
                      onClick={async () => {
                        const m = String(boldUrl || "").match(/LNK_[A-Z0-9]+/i);
                        if (!m) return;
                        const st = await fetchBoldPaymentLink(m[0]);
                        setBoldStatus(st.status || (st.paid ? "PAID" : "PENDIENTE"));
                        setBoldPaid(Boolean(st.paid));
                      }}
                    >
                      Consultar si ya pagó
                    </Button>
                  </div>
                </div>
              ) : null}

              {(needsEvidence || methodCode === "transferencia") && !isCash ? (
                <div className="space-y-2 rounded-lg border border-dashed p-3 text-sm">
                  <p className="text-muted-foreground">Comprobante</p>
                  {evidenceUrl ? (
                    <p className="truncate text-xs">{evidenceUrl}</p>
                  ) : null}
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setUploading(true);
                      try {
                        const up = await uploadHotelEvidence(file);
                        setEvidenceUrl(up.key || up.uri || "");
                      } finally {
                        setUploading(false);
                        e.target.value = "";
                      }
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    className="rounded-xl"
                    disabled={uploading}
                    onClick={() => fileRef.current?.click()}
                  >
                    {uploading ? "Subiendo…" : "Subir comprobante"}
                  </Button>
                </div>
              ) : null}

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-xl"
                  onClick={() => setStep(1)}
                >
                  Atrás
                </Button>
                <Button
                  type="button"
                  className="rounded-xl"
                  disabled={!canContinueStep2()}
                  onClick={() => setStep(3)}
                >
                  Continuar
                </Button>
              </div>
            </section>
          ) : null}

          {step === 3 ? (
            <section className="max-w-lg space-y-3 rounded-xl border bg-card p-4">
              <h2 className="text-base font-semibold">Confirmar</h2>
              <ul className="text-sm">
                {selectedItems.map((it) => (
                  <li key={it.sale_id} className="flex justify-between border-b py-1">
                    <span>{it.pet_name || "Mascota"}</span>
                    <span className="tabular-nums">${money(it.total)}</span>
                  </li>
                ))}
              </ul>
              <p className="flex justify-between text-sm font-semibold">
                <span>Total · módulo {sourceModuleLabel("hotel")}</span>
                <span className="tabular-nums">${money(selectedTotal)}</span>
              </p>
              <p className="text-xs text-muted-foreground">
                Medio: {selectedMethod.label || methodCode}
                {isCash ? " (mostrador)" : ""}
                {needsEvidence || evidenceUrl
                  ? " · quedará pendiente de validación hasta que alguien confirme el ingreso"
                  : ""}
                {isBold && boldPaid ? " · Bold PAID" : ""}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-xl"
                  onClick={() => setStep(2)}
                >
                  Atrás
                </Button>
                <Button
                  type="button"
                  className="rounded-xl"
                  disabled={collect.isPending}
                  onClick={() => collect.mutate()}
                >
                  {collect.isPending ? "Guardando…" : confirmLabel()}
                </Button>
              </div>
              {collect.isError ? (
                <p className="text-sm text-destructive" role="alert">
                  {(collect.error as Error).message || "No se pudo cobrar"}
                </p>
              ) : null}
              {collect.isSuccess ? (
                <p className="text-sm text-muted-foreground" role="status">
                  Cobro registrado
                  {collect.data?.status === "pendiente_validacion"
                    ? " · pendiente de validación"
                    : " · cerrado"}
                  .
                </p>
              ) : null}
            </section>
          ) : null}
        </>
      ) : (
        <Empty message="Elegí un dueño para cobrar ventas hotel pendientes." />
      )}

      <section className="mt-8 space-y-3" aria-labelledby="pending-val-title">
        <h2 id="pending-val-title" className="text-base font-semibold">
          Comprobantes por validar
        </h2>
        {(pendingQ.data?.items ?? []).length === 0 ? (
          <Empty message="No hay comprobantes pendientes en esta sede." />
        ) : (
          <ul className="space-y-2">
            {(pendingQ.data?.items ?? []).map((t) => (
              <li
                key={t.id}
                className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3 text-sm"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {t.owner_name || "Dueño"} · ${money(t.total_amount)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t.pet_names || "—"} · {t.payment_method}
                    {t.payment_evidence_url ? (
                      <>
                        {" · "}
                        <button
                          type="button"
                          className="underline"
                          onClick={() => {
                            setEvidenceOpenError(null);
                            void openHotelEvidence(t.payment_evidence_url!).catch((err) => {
                              setEvidenceOpenError(
                                err instanceof Error
                                  ? err.message
                                  : "No se pudo abrir el comprobante",
                              );
                            });
                          }}
                        >
                          Ver comprobante
                        </button>
                      </>
                    ) : null}
                  </p>
                </div>
                <Button
                  type="button"
                  className="rounded-xl"
                  disabled={validate.isPending}
                  onClick={() => validate.mutate(t.id)}
                >
                  Validar y cerrar cobro
                </Button>
              </li>
            ))}
          </ul>
        )}
        {validate.isError ? (
          <p className="text-sm text-destructive" role="alert">
            {(validate.error as Error).message || "No se pudo validar"}
          </p>
        ) : null}
        {evidenceOpenError ? (
          <p className="text-sm text-destructive" role="alert">
            {evidenceOpenError}
          </p>
        ) : null}
      </section>
    </AppShell>
  );
}
