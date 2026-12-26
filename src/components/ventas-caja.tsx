import { useEffect, useMemo, useRef, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronRight, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Empty } from "@/components/ui-kit";
import { CouponApplyFields } from "@/components/coupon-apply-fields";
import { PaymentMethodFields } from "@/components/payment-method-fields";
import { ApiError, api, openTicketEvidence, resolveMediaUrl, uploadSaleEvidence } from "@/lib/api";
import { cop } from "@/lib/format";
import { cn } from "@/lib/utils";
import { formatCopInput, parseCopInput } from "@/lib/cop-input";
import { loadErrorMessage } from "@/lib/load-error";
import { TECH_SERVICES_LABEL } from "@/lib/payment-fee";
import { getLoyaltyCustomer, paymentMethodsQuery, type PromoValidate } from "@/lib/spa-queries";
import { canAccessPath } from "@/lib/roles";
import type { AppUser } from "@/lib/roles";

export type PendingItem = {
  kind: "spa_appointment" | "hotel_sale" | "vet_charge";
  module: string;
  id: string;
  pet_id: string | null;
  pet_name: string | null;
  photo_url: string | null;
  owner_id: string | null;
  owner_name: string | null;
  description: string;
  amount: number;
  can_void: boolean;
  can_edit_amount: boolean;
};

type SearchHit = {
  pet_id: string;
  pet_name: string;
  photo_url: string | null;
  owner_id: string | null;
  owner_name: string;
};

const MODULE_LABEL: Record<string, string> = {
  spa: "Spa",
  hotel: "Hotel",
  veterinary: "Veterinaria",
};

type ChargeCatalog = {
  services: { id: string; name: string; price: number; module?: string }[];
  presentations: { id: string; name: string; price: number; module?: string }[];
  vitrina?: { id: string; name: string; price: number; module?: string }[];
};

type CajaQuote = {
  total: number;
  discount: number;
  surcharge: number;
};

const PAGE_SIZE = 20;

/** Mismo criterio que el servidor: Bold y datáfono piden confirmar el pago en el aparato. */
function isDatafonoMethod(code: string): boolean {
  return /^(bold|dat[aá]fono$)/i.test(code);
}

function isConflict(error: unknown): boolean {
  return error instanceof ApiError && error.status === 409;
}

function isTotalChanged(error: unknown): boolean {
  const detail = error instanceof ApiError ? error.detail : null;
  return (
    typeof detail === "object" &&
    detail !== null &&
    (detail as { code?: unknown }).code === "total_changed"
  );
}

type PendingTicket = {
  id: string;
  total_amount: number;
  payment_method: string;
  owner_name?: string | null;
  pet_names?: string | null;
};

function PendingRow({
  item,
  opensPet,
  picked,
  onClick,
}: {
  item: PendingItem;
  opensPet: boolean;
  picked: boolean;
  onClick: () => void;
}) {
  const name = item.pet_name || "Sin mascota";
  // La descripción llega como «Mascota · Concepto» y el nombre ya está en la fila.
  const concept =
    item.pet_name && item.description.startsWith(`${item.pet_name} · `)
      ? item.description.slice(item.pet_name.length + 3)
      : item.description;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={opensPet ? undefined : picked}
      className={cn(
        "flex min-w-0 flex-1 items-center gap-3 rounded-2xl border-2 p-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        picked
          ? "border-primary bg-primary/10"
          : "border-transparent bg-secondary/60 hover:border-primary/30",
      )}
    >
      {item.photo_url ? (
        <img
          src={resolveMediaUrl(item.photo_url)}
          alt=""
          width={44}
          height={44}
          className="h-11 w-11 shrink-0 rounded-full object-cover"
        />
      ) : (
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-secondary text-xs">
          {name.slice(0, 1)}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <strong className="block truncate">{name}</strong>
        {item.owner_name ? (
          <span className="block truncate text-sm text-muted-foreground">
            Dueño: {item.owner_name}
          </span>
        ) : null}
        <span className="block text-sm">{concept}</span>
        <span className="text-xs text-muted-foreground">
          {MODULE_LABEL[item.module] || item.module}
          {picked ? " · Se cobra ahora" : ""}
        </span>
      </span>
      <span className="shrink-0 text-sm font-semibold">{cop(item.amount)}</span>
      {opensPet ? (
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
      ) : null}
    </button>
  );
}

export function VentasCaja({
  user,
  locationId,
  isAdmin,
}: {
  user: AppUser | null | undefined;
  locationId: string;
  isAdmin: boolean;
}) {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [petId, setPetId] = useState("");
  const [picked, setPicked] = useState<Record<string, PendingItem>>({});
  const [page, setPage] = useState(1);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [method, setMethod] = useState("efectivo");
  const [evidenceUrl, setEvidenceUrl] = useState("");
  const [datafonoConfirmed, setDatafonoConfirmed] = useState(false);
  const [concept, setConcept] = useState("");
  const [conceptQ, setConceptQ] = useState("");
  const [selectedPetName, setSelectedPetName] = useState("");
  const [selectedOwnerName, setSelectedOwnerName] = useState("");
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [promo, setPromo] = useState<PromoValidate | null>(null);
  const [live, setLive] = useState("");
  const [voidTarget, setVoidTarget] = useState<PendingItem | null>(null);
  const methodsQ = useQuery(paymentMethodsQuery);
  const catalogQ = useQuery({
    queryKey: ["ventas-charge-catalog"],
    enabled: Boolean(petId) && addOpen,
    queryFn: () => api<ChargeCatalog>("/ventas/charge-catalog"),
  });
  const loyalty = useQuery({
    queryKey: ["loyalty-customer", ownerId],
    queryFn: () => getLoyaltyCustomer(ownerId),
    enabled: Boolean(ownerId),
  });
  const searchQ = useQuery({
    queryKey: ["ventas-search", q],
    enabled: q.trim().length >= 3,
    queryFn: () => api<{ items: SearchHit[] }>(`/ventas/search?q=${encodeURIComponent(q.trim())}`),
  });
  const validationQ = useQuery({
    queryKey: ["ventas-pending-validation", locationId],
    enabled: Boolean(locationId),
    queryFn: () =>
      api<{ items: PendingTicket[] }>(
        `/ventas/pending-validation?location_id=${encodeURIComponent(locationId)}`,
      ),
  });
  const pendingQ = useQuery({
    queryKey: ["ventas-pending", locationId, petId, page],
    enabled: Boolean(locationId),
    // Al cambiar de página se ve la anterior; al cambiar de mascota o sede, no.
    placeholderData: (previous, query) =>
      query?.queryKey[1] === locationId && query?.queryKey[2] === petId
        ? keepPreviousData(previous)
        : undefined,
    queryFn: () => {
      const params = new URLSearchParams({
        location_id: locationId,
        page: String(page),
        page_size: String(PAGE_SIZE),
      });
      if (petId) params.set("pet_id", petId);
      return api<{ items: PendingItem[]; total: number; page: number; page_size: number }>(
        `/ventas/pending?${params.toString()}`,
      );
    },
  });
  // Un dueño puede pagar por varias mascotas a la vez: sus otros cargos se ofrecen aparte.
  const ownerPendingQ = useQuery({
    queryKey: ["ventas-pending", locationId, "owner", ownerId],
    enabled: Boolean(locationId && petId && ownerId),
    queryFn: () =>
      api<{ items: PendingItem[] }>(
        `/ventas/pending?${new URLSearchParams({
          location_id: locationId,
          owner_id: ownerId,
          page_size: String(PAGE_SIZE),
        }).toString()}`,
      ),
  });
  const items = pendingQ.data?.items ?? [];
  const otherPetItems = petId
    ? (ownerPendingQ.data?.items ?? []).filter((item) => item.pet_id && item.pet_id !== petId)
    : [];
  const pendingTotal = pendingQ.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(pendingTotal / PAGE_SIZE));
  const chosen = Object.values(picked);
  const ownersChosen = new Set(chosen.map((item) => item.owner_id).filter(Boolean));
  const mixedOwners = ownersChosen.size > 1;
  const couponBase = chosen
    .filter((item) => item.kind !== "spa_appointment")
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const canAgenda = canAccessPath(user?.role, "/panel/agenda", user?.modules);
  const conceptNeedle = conceptQ.trim().toLowerCase();
  const conceptGroups = (
    [
      ["Spa · servicios", "service", catalogQ.data?.services, "spa"],
      ["Spa · presentaciones", "item", catalogQ.data?.presentations, "spa"],
      ["Vitrina", "item", catalogQ.data?.vitrina, "spa"],
      ["Veterinaria · servicios", "service", catalogQ.data?.services, "veterinary"],
      ["Veterinaria · presentaciones", "item", catalogQ.data?.presentations, "veterinary"],
      ["Hotel · presentaciones", "item", catalogQ.data?.presentations, "hotel"],
      ["Hotel · vitrina", "item", catalogQ.data?.vitrina, "hotel"],
    ] as const
  ).map(([label, kind, rows, module]) => ({
    label,
    options: (rows ?? [])
      .filter(
        (row) =>
          (row.module ?? "spa") === module &&
          row.price > 0 &&
          (!conceptNeedle || row.name.toLowerCase().includes(conceptNeedle)),
      )
      .map((row) => ({ value: `${kind}:${row.id}`, text: `${row.name} · ${cop(row.price)}` })),
  }));
  const conceptVisible = conceptGroups.some((group) =>
    group.options.some((option) => option.value === concept),
  );
  const showHits = q.trim().length >= 3 && !petId;

  // Cargo tocado en la lista general: queda incluido al cargar la mascota.
  const preselectRef = useRef<PendingItem | null>(null);
  const topRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const first = preselectRef.current;
    preselectRef.current = null;
    setPicked(first ? { [`${first.kind}:${first.id}`]: first } : {});
    setPage(1);
    setPromo(null);
  }, [ownerId, petId, locationId]);

  const selectPet = (hit: SearchHit) => {
    setOwnerId(hit.owner_id ?? "");
    setPetId(hit.pet_id);
    setSelectedPetName(hit.pet_name);
    setSelectedOwnerName(hit.owner_name);
    setSelectedPhoto(hit.photo_url);
    setConcept("");
    setConceptQ("");
    setQ("");
    setPromo(null);
    setLive(`Pendientes de ${hit.pet_name}, dueño ${hit.owner_name}.`);
  };

  const togglePicked = (item: PendingItem) => {
    const key = `${item.kind}:${item.id}`;
    setPicked((prev) => {
      if (!prev[key]) return { ...prev, [key]: item };
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  /** En la lista general, tocar un cargo elige su mascota; con la mascota elegida, lo suma o lo saca. */
  const onPendingClick = (item: PendingItem) => {
    if (petId || !item.pet_id) {
      togglePicked(item);
      return;
    }
    preselectRef.current = item;
    selectPet({
      pet_id: item.pet_id,
      pet_name: item.pet_name || "Mascota",
      photo_url: item.photo_url,
      owner_id: item.owner_id,
      owner_name: item.owner_name || "sin registrar",
    });
    // La lista puede ser larga: se vuelve arriba, donde queda la mascota elegida.
    topRef.current?.scrollIntoView({ block: "start" });
  };

  useEffect(() => {
    setPromo(null);
  }, [couponBase]);

  const pendingReady = pendingQ.isSuccess && !pendingQ.isPlaceholderData;
  useEffect(() => {
    if (pendingReady && page > pageCount) setPage(pageCount);
  }, [pendingReady, page, pageCount]);

  // Un concepto que el filtro oculta no se puede agregar sin verlo.
  useEffect(() => {
    if (concept && !conceptVisible) setConcept("");
  }, [concept, conceptVisible]);

  const closeAdd = () => {
    setAddOpen(false);
    setConcept("");
    setConceptQ("");
  };

  const selectedMethod = (methodsQ.data ?? []).find((row) => row.code === method);
  const needsEvidence = Boolean(selectedMethod?.require_evidence) && !evidenceUrl;
  const needsDatafono = isDatafonoMethod(method);
  const needsDatafonoConfirm = needsDatafono && !datafonoConfirmed;

  const charge = {
    location_id: locationId,
    payment_method: method,
    items: chosen.map((item) => ({ kind: item.kind, id: item.id })),
    ...(promo?.valid && promo.code ? { coupon_code: promo.code } : {}),
    ...(promo?.valid && promo.loyalty_reward_id
      ? { loyalty_reward_id: promo.loyalty_reward_id }
      : {}),
    ...(promo?.valid && promo.promotion_id && !promo.code
      ? { promotion_id: promo.promotion_id }
      : {}),
  };
  // Comprobante y confirmación valen para un cobro puntual: si cambia algo, se piden de nuevo.
  const chargeKey = JSON.stringify([petId, charge, chosen.map((item) => item.amount)]);
  const chargeKeyRef = useRef(chargeKey);
  useEffect(() => {
    chargeKeyRef.current = chargeKey;
    setEvidenceUrl("");
    setDatafonoConfirmed(false);
  }, [chargeKey]);

  const quoteQ = useQuery({
    queryKey: ["ventas-quote", chargeKey],
    enabled: Boolean(locationId && method) && chosen.length > 0 && !mixedOwners,
    queryFn: () => api<CajaQuote>("/ventas/quote", { method: "POST", body: charge }),
    retry: false,
    staleTime: 0,
    gcTime: 0,
    // Un refresco automático durante el cobro vería los cargos ya cobrados.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const quoted = quoteQ.isSuccess && !quoteQ.isFetching ? quoteQ.data : null;

  /** Otra persona cobró o quitó algo: se recarga la cola y se suelta la selección vieja. */
  const refreshAfterConflict = async (error: unknown) => {
    if (!isConflict(error)) return;
    if (isTotalChanged(error)) {
      setDatafonoConfirmed(false);
      await qc.invalidateQueries({ queryKey: ["ventas-quote"] });
    } else {
      setPicked({});
    }
    await qc.invalidateQueries({ queryKey: ["ventas-pending"] });
  };

  const quoteError = quoteQ.error;
  useEffect(() => {
    if (!isConflict(quoteError)) return;
    toast.error((quoteError as Error).message);
    setPicked({});
    void qc.invalidateQueries({ queryKey: ["ventas-pending"] });
  }, [quoteError, qc]);

  const checkout = useMutation({
    mutationFn: (expectedTotal: number) =>
      api<{ ok: boolean; ticket_status?: string | null }>("/ventas/checkout", {
        method: "POST",
        body: {
          ...charge,
          expected_total: expectedTotal,
          payment_evidence_url: evidenceUrl || undefined,
          bold_channel: needsDatafono ? "datafono" : undefined,
          bold_payment_confirmed: needsDatafono && datafonoConfirmed,
        },
      }),
    onSuccess: async (result) => {
      setPicked({});
      setPromo(null);
      setEvidenceUrl("");
      setDatafonoConfirmed(false);
      const pendingValidation = result.ticket_status === "pendiente_validacion";
      const message = pendingValidation ? "Cobro enviado a validación." : "Cobro registrado.";
      setLive(message);
      toast.success(message);
      await qc.invalidateQueries({ queryKey: ["ventas-pending"] });
      await qc.invalidateQueries({ queryKey: ["ventas-pending-validation"] });
      await qc.invalidateQueries({ queryKey: ["sales"] });
      await qc.invalidateQueries({ queryKey: ["appointments"] });
      await qc.invalidateQueries({ queryKey: ["finance"] });
    },
    onError: async (error: Error) => {
      setLive(error.message);
      toast.error(error.message);
      await refreshAfterConflict(error);
    },
  });
  const validateMut = useMutation({
    mutationFn: (ticketId: string) =>
      api(`/ventas/tickets/${encodeURIComponent(ticketId)}/validate`, { method: "POST" }),
    onSuccess: async () => {
      setLive("Pago confirmado.");
      toast.success("Pago confirmado");
      await qc.invalidateQueries({ queryKey: ["ventas-pending-validation"] });
      await qc.invalidateQueries({ queryKey: ["sales"] });
      await qc.invalidateQueries({ queryKey: ["appointments"] });
      await qc.invalidateQueries({ queryKey: ["finance"] });
    },
    onError: (error: Error) => {
      setLive(error.message);
      toast.error(error.message);
    },
  });
  const voidMut = useMutation({
    mutationFn: (item: PendingItem) =>
      api("/ventas/pending/void", { method: "POST", body: { kind: item.kind, id: item.id } }),
    onSuccess: async (_result, item) => {
      setVoidTarget(null);
      setPicked((prev) => {
        const next = { ...prev };
        delete next[`${item.kind}:${item.id}`];
        return next;
      });
      setLive("Cargo quitado.");
      toast.success("Cargo quitado");
      await qc.invalidateQueries({ queryKey: ["ventas-pending"] });
    },
    onError: async (error: Error) => {
      setLive(error.message);
      toast.error(error.message);
      if (isConflict(error)) setVoidTarget(null);
      await refreshAfterConflict(error);
    },
  });
  const patchAmount = useMutation({
    mutationFn: ({ id, amount }: { id: string; amount: number }) =>
      api(`/ventas/pending/vet_charge/${id}`, { method: "PATCH", body: { amount } }),
    onSuccess: async (_result, { id, amount }) => {
      setPicked((prev) => {
        const key = `vet_charge:${id}`;
        const item = prev[key];
        return item ? { ...prev, [key]: { ...item, amount } } : prev;
      });
      setAmounts((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      toast.success("Valor actualizado");
      await qc.invalidateQueries({ queryKey: ["ventas-pending"] });
    },
    onError: async (error: Error) => {
      toast.error(error.message);
      await refreshAfterConflict(error);
    },
  });
  const addCharge = useMutation({
    mutationFn: () => {
      const [kind, id] = concept.split(":");
      return api("/ventas/charges", {
        method: "POST",
        body: {
          pet_id: petId,
          owner_id: ownerId || undefined,
          location_id: locationId,
          service_id: kind === "service" ? id : undefined,
          inventory_item_id: kind === "item" ? id : undefined,
        },
      });
    },
    onSuccess: async () => {
      closeAdd();
      setPage(1);
      setLive("Concepto agregado.");
      toast.success("Concepto agregado");
      await qc.invalidateQueries({ queryKey: ["ventas-pending"] });
    },
    onError: (error: Error) => {
      setLive(error.message);
      toast.error(error.message);
    },
  });

  const hits = searchQ.data?.items ?? [];
  const hint = useMemo(() => {
    if (petId) return `Pendientes de ${selectedPetName}, dueño ${selectedOwnerName}.`;
    if (q.trim().length < 3)
      return "Escribí al menos 3 letras del nombre de la mascota o del dueño.";
    if (searchQ.isPending) return "Buscando.";
    if (searchQ.isError) return loadErrorMessage(searchQ.error);
    if (!hits.length) return "Sin coincidencias.";
    return `${hits.length} resultado${hits.length === 1 ? "" : "s"}.`;
  }, [
    petId,
    selectedPetName,
    selectedOwnerName,
    q,
    searchQ.isPending,
    searchQ.isError,
    searchQ.error,
    hits.length,
  ]);

  return (
    <div className="space-y-4">
      <div ref={topRef} className="scroll-mt-32">
        <Label htmlFor="ventas-buscar">Buscar mascota o dueño</Label>
        <Input
          id="ventas-buscar"
          type="search"
          className="mt-1 h-11 rounded-xl"
          value={q}
          autoComplete="off"
          placeholder="Mínimo 3 letras"
          aria-autocomplete="list"
          aria-controls="ventas-buscar-hits"
          aria-expanded={showHits}
          onChange={(event) => {
            setQ(event.target.value);
            if (petId) {
              setOwnerId("");
              setPetId("");
              setSelectedPetName("");
              setSelectedOwnerName("");
              setSelectedPhoto(null);
              setPromo(null);
            }
          }}
        />
        <p className="mt-1 text-sm text-muted-foreground" aria-live="polite">
          {hint}
        </p>
        {showHits ? (
          <ul
            id="ventas-buscar-hits"
            className="mt-2 grid gap-2"
            role="listbox"
            aria-label="Resultados"
          >
            {hits.map((hit) => (
              <li key={hit.pet_id} role="option" aria-selected={false}>
                <button
                  type="button"
                  className="flex w-full items-center gap-3 rounded-2xl bg-secondary/60 p-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => selectPet(hit)}
                >
                  {hit.photo_url ? (
                    <img
                      src={resolveMediaUrl(hit.photo_url)}
                      alt=""
                      width={44}
                      height={44}
                      className="h-11 w-11 rounded-full object-cover"
                    />
                  ) : (
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-xs">
                      {hit.pet_name.slice(0, 1)}
                    </span>
                  )}
                  <span>
                    <strong className="block">{hit.pet_name}</strong>
                    <span className="text-sm text-muted-foreground">Dueño: {hit.owner_name}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {petId ? (
          <div className="mt-2 flex items-center gap-3 rounded-2xl bg-secondary/60 p-2">
            {selectedPhoto ? (
              <img
                src={resolveMediaUrl(selectedPhoto)}
                alt=""
                width={44}
                height={44}
                className="h-11 w-11 rounded-full object-cover"
              />
            ) : (
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-xs">
                {selectedPetName.slice(0, 1)}
              </span>
            )}
            <span>
              <strong className="block">{selectedPetName}</strong>
              <span className="text-sm text-muted-foreground">Dueño: {selectedOwnerName}</span>
            </span>
          </div>
        ) : null}
        {ownerId || petId ? (
          <Button
            type="button"
            variant="outline"
            className="mt-2"
            onClick={() => {
              setOwnerId("");
              setPetId("");
              setSelectedPetName("");
              setSelectedOwnerName("");
              setSelectedPhoto(null);
              setConcept("");
              setConceptQ("");
              setAddOpen(false);
              setPromo(null);
              setQ("");
              setLive("Pendientes de la sede.");
            }}
          >
            Ver todos los pendientes
          </Button>
        ) : null}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card-soft space-y-3 p-5">
          <h2 className="font-display text-lg font-semibold text-primary">Descripción</h2>
          <p className="text-sm text-muted-foreground">
            {petId
              ? "Tocá los cargos que se cobran ahora."
              : "Tocá un pendiente para cargar la mascota y cobrarlo."}
          </p>
          {pendingQ.isError ? (
            <Empty message={loadErrorMessage(pendingQ.error)} />
          ) : pendingQ.isPending ? (
            <p className="text-sm text-muted-foreground">Cargando pendientes.</p>
          ) : items.length === 0 ? (
            <p className="text-sm text-muted-foreground">Sin pendientes en esta sede.</p>
          ) : (
            <ul className="grid gap-3">
              {items.map((item) => {
                const key = `${item.kind}:${item.id}`;
                const amountText = amounts[item.id] ?? formatCopInput(item.amount);
                const amountValue = parseCopInput(amountText);
                return (
                  <li key={key}>
                    <div className="flex items-center gap-1">
                      <PendingRow
                        item={item}
                        opensPet={!petId && Boolean(item.pet_id)}
                        picked={Boolean(picked[key])}
                        onClick={() => onPendingClick(item)}
                      />
                      {item.can_void && (petId || !item.pet_id) ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-11 w-11"
                          aria-label={`Quitar ${item.description}, ${cop(item.amount)}`}
                          onClick={() => setVoidTarget(item)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      ) : null}
                    </div>
                    {isAdmin && item.can_edit_amount && (petId || !item.pet_id) ? (
                      <div className="mt-2 flex flex-wrap items-end gap-2 px-1">
                        <div className="min-w-40 flex-1">
                          <Label htmlFor={`valor-${item.id}`}>Valor de {item.description}</Label>
                          <Input
                            id={`valor-${item.id}`}
                            className="mt-1 h-11"
                            inputMode="decimal"
                            value={amountText}
                            disabled={patchAmount.isPending}
                            aria-invalid={amountValue === null}
                            aria-describedby={
                              amountValue === null ? `valor-error-${item.id}` : undefined
                            }
                            onChange={(event) =>
                              setAmounts((prev) => ({ ...prev, [item.id]: event.target.value }))
                            }
                          />
                          {amountValue === null ? (
                            <p
                              id={`valor-error-${item.id}`}
                              className="mt-1 text-xs text-destructive"
                            >
                              Escribí un valor válido, por ejemplo 80.000.
                            </p>
                          ) : null}
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          disabled={amountValue === null || patchAmount.isPending}
                          onClick={() => {
                            if (amountValue !== null) {
                              patchAmount.mutate({ id: item.id, amount: amountValue });
                            }
                          }}
                        >
                          Guardar valor
                        </Button>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
          {otherPetItems.length ? (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-foreground">
                Otras mascotas de {selectedOwnerName}
              </h3>
              <ul className="grid gap-3">
                {otherPetItems.map((item) => {
                  const key = `${item.kind}:${item.id}`;
                  return (
                    <li key={key} className="flex">
                      <PendingRow
                        item={item}
                        opensPet={false}
                        picked={Boolean(picked[key])}
                        onClick={() => togglePicked(item)}
                      />
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
          <button
            type="button"
            className="flex min-h-16 w-full items-center justify-center rounded-2xl border-2 border-dashed border-primary text-3xl text-primary disabled:cursor-not-allowed disabled:opacity-45"
            disabled={!petId || !locationId}
            aria-label={
              petId
                ? `Agregar concepto a ${selectedPetName}`
                : "Buscá la mascota para agregar un concepto"
            }
            onClick={() => setAddOpen(true)}
          >
            +
          </button>
          {!petId ? (
            <p className="text-sm text-muted-foreground">
              Buscá la mascota para agregar un concepto.
            </p>
          ) : null}
          {pendingTotal > PAGE_SIZE ? (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <p className="text-sm text-muted-foreground" aria-live="polite">
                Página {page} de {pageCount} · {pendingTotal} pendientes
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={page <= 1 || pendingQ.isPlaceholderData}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                >
                  Anterior
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={page >= pageCount || pendingQ.isPlaceholderData}
                  onClick={() => setPage((current) => current + 1)}
                >
                  Siguiente
                </Button>
              </div>
            </div>
          ) : null}
        </section>

        <section className="card-soft space-y-3 p-5">
          <h2 className="font-display text-lg font-semibold text-primary">Cobro</h2>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            Seleccionados: {chosen.length}
            {quoted ? (
              <>
                {" · "}
                <strong className="text-foreground">Total a cobrar {cop(quoted.total)}</strong>
              </>
            ) : quoteQ.isFetching ? (
              " · Calculando el total."
            ) : null}
          </p>
          {quoteQ.isError && !quoteQ.isFetching ? (
            <p className="text-sm text-destructive" role="alert">
              {loadErrorMessage(quoteQ.error)}{" "}
              <button type="button" className="underline" onClick={() => void quoteQ.refetch()}>
                Reintentar
              </button>
            </p>
          ) : null}
          {mixedOwners ? (
            <p className="text-sm text-destructive" role="alert">
              Un cobro no puede juntar dueños distintos.
            </p>
          ) : null}
          <CouponApplyFields
            subtotal={couponBase}
            customerId={ownerId || chosen[0]?.owner_id || null}
            petId={petId || chosen[0]?.pet_id || null}
            value={promo}
            onChange={setPromo}
            rewards={(loyalty.data?.available ?? []).map((r) => ({ id: r.id, label: r.label }))}
          />
          {chosen.length > 0 && couponBase <= 0 ? (
            <p className="text-sm text-muted-foreground">
              La cita de spa se cobra con su comprobante. El cupón aplica a hotel, veterinaria o un
              concepto agregado.
            </p>
          ) : null}
          {quoted && quoted.discount > 0 ? (
            <p className="text-sm text-muted-foreground">Descuento −{cop(quoted.discount)}</p>
          ) : null}
          {quoted && quoted.surcharge > 0 ? (
            <p className="text-sm text-muted-foreground">
              Incluye {cop(quoted.surcharge)} de {TECH_SERVICES_LABEL.toLowerCase()}.
            </p>
          ) : null}
          <PaymentMethodFields
            methods={methodsQ.data ?? []}
            methodCode={method}
            onMethodChange={setMethod}
            evidenceUrl={evidenceUrl}
            onEvidenceUrl={setEvidenceUrl}
            uploadEvidence={async (file) => {
              const startedFor = chargeKeyRef.current;
              const { key } = await uploadSaleEvidence(file);
              if (chargeKeyRef.current !== startedFor) {
                throw new Error("El cobro cambió. Adjuntá el comprobante de nuevo.");
              }
              return key;
            }}
            disabled={checkout.isPending}
            purpose="cobro"
            allowBoldLink={false}
          />
          {needsDatafono ? (
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border px-4 py-3 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-primary"
                checked={datafonoConfirmed}
                disabled={checkout.isPending}
                onChange={(event) => setDatafonoConfirmed(event.target.checked)}
              />
              <span>
                Confirmación de pago validada
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  Cobrá el total en el datáfono. Al activar la casilla confirmas que aprobó la
                  operación.
                </span>
              </span>
            </label>
          ) : null}
          <Button
            type="button"
            disabled={
              !chosen.length ||
              mixedOwners ||
              needsEvidence ||
              needsDatafonoConfirm ||
              !quoted ||
              checkout.isPending
            }
            onClick={() => quoted && checkout.mutate(quoted.total)}
          >
            Cobrar
          </Button>
          {canAgenda ? (
            <Button type="button" variant="outline" asChild>
              <Link
                to="/panel/agenda"
                search={{
                  google: undefined,
                  service: undefined,
                  pet: undefined,
                  modulo: undefined,
                }}
              >
                Agendar
              </Link>
            </Button>
          ) : null}
          <p className="text-sm text-muted-foreground">
            Agendar abre la agenda. Lo que se agenda o se reserva queda pendiente y se cobra en esta
            caja.
          </p>
          <p className="sr-only" aria-live="polite">
            {live}
          </p>
        </section>
      </div>

      <section className="card-soft mt-4 space-y-3 p-5" aria-labelledby="ventas-validar-title">
        <h2 id="ventas-validar-title" className="font-display text-lg font-semibold text-primary">
          Pagos por confirmar
        </h2>
        <p className="text-sm text-muted-foreground">
          Son pagos por Nequi, transferencia u otro medio que enviaron comprobante. Cuando veas el
          dinero en la cuenta, confirmalos.
        </p>
        {validationQ.isError ? (
          <Empty message={loadErrorMessage(validationQ.error)} />
        ) : validationQ.isLoading ? (
          <p className="text-sm text-muted-foreground">Cargando pagos.</p>
        ) : (validationQ.data?.items ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Todo al día: no hay pagos por confirmar en esta sede.
          </p>
        ) : (
          <ul className="space-y-2">
            {(validationQ.data?.items ?? []).map((ticket) => (
              <li
                key={ticket.id}
                className="flex flex-wrap items-center gap-3 rounded-xl border border-border p-3 text-sm"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {ticket.owner_name || "Dueño"} · {cop(ticket.total_amount)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {ticket.pet_names || "—"} · {ticket.payment_method}
                    {" · "}
                    <button
                      type="button"
                      className="underline underline-offset-2"
                      onClick={() => {
                        void openTicketEvidence(ticket.id).catch((error: Error) => {
                          toast.error(error.message);
                        });
                      }}
                    >
                      Ver comprobante
                    </button>
                  </p>
                </div>
                <Button
                  type="button"
                  className="rounded-xl"
                  disabled={validateMut.isPending}
                  onClick={() => validateMut.mutate(ticket.id)}
                >
                  Confirmar pago
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Dialog open={addOpen} onOpenChange={(open) => (open ? setAddOpen(true) : closeAdd())}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogTitle>Agregar concepto a {selectedPetName || "la mascota"}</DialogTitle>
          <DialogDescription>
            Un servicio, una presentación o un producto de vitrina, con su precio. La estadía o el
            colegio de hotel se cobra con la venta del egreso.
          </DialogDescription>
          {catalogQ.isPending ? (
            <p className="text-sm text-muted-foreground">Cargando conceptos.</p>
          ) : catalogQ.isError ? (
            <p className="text-sm text-destructive">{loadErrorMessage(catalogQ.error)}</p>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="ventas-concepto-filtro">Filtrar conceptos</Label>
              <Input
                id="ventas-concepto-filtro"
                className="h-11 rounded-xl"
                value={conceptQ}
                autoComplete="off"
                placeholder="Baño, vacuna, shampoo, hotel…"
                onChange={(event) => setConceptQ(event.target.value)}
              />
              <Label htmlFor="ventas-concepto">Concepto</Label>
              <select
                id="ventas-concepto"
                className="h-11 w-full rounded-xl border border-input bg-transparent px-3 text-sm"
                value={concept}
                onChange={(event) => setConcept(event.target.value)}
              >
                <option value="">Elegí el concepto</option>
                {conceptGroups.map((group) =>
                  group.options.length ? (
                    <optgroup key={group.label} label={group.label}>
                      {group.options.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.text}
                        </option>
                      ))}
                    </optgroup>
                  ) : null,
                )}
              </select>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={closeAdd}>
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={addCharge.isPending || !concept || !locationId || catalogQ.isPending}
              onClick={() => addCharge.mutate()}
            >
              Agregar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(voidTarget)} onOpenChange={(open) => !open && setVoidTarget(null)}>
        <DialogContent>
          <DialogTitle>Quitar cargo pendiente</DialogTitle>
          <DialogDescription>
            {voidTarget
              ? `Se quita ${voidTarget.description} por ${cop(voidTarget.amount)}.`
              : "Confirmá para quitar el cargo."}
          </DialogDescription>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setVoidTarget(null)}>
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={voidMut.isPending}
              onClick={() => voidTarget && voidMut.mutate(voidTarget)}
            >
              Quitar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
