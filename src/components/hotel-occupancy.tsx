import { useEffect, useMemo, useState } from "react"; // useEffect: NewReservationDialog sync draft
import { Link, useRouteContext } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { api, resolveMediaUrl } from "@/lib/api";
import { canAccessPath } from "@/lib/roles";
import { getLocations } from "@/lib/spa-queries";
import { hotelCellOwnerLine, hotelCellPetLine, hotelCellPetsLine } from "@/lib/hotel-occupancy-label";
import { AppShell } from "@/components/app-shell";
import { HotelRequests } from "@/components/hotel-requests";
import { Empty } from "@/components/ui-kit";
import { Button } from "@/components/ui/button";
import { periodChargePreview, planOptionLabel, type PlanProduct } from "@/lib/hotel-plans";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  addDays,
  startOfWeekMonday,
  weekRangeLabel,
  ymd,
} from "@/lib/client-agenda";

/** Mismo orden de columnas que la agenda del cliente (WeekSlotGrid). */
const DAY_SHORT = ["LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB", "DOM"] as const;

type OccupancyCell = {
  kind: string;
  pet_name?: string;
  owner_name?: string | null;
  reason?: string;
  note?: string | null;
  reservation_id?: string;
  pet_id?: string | null;
  owner_id?: string | null;
  stay_id?: string | null;
  stay_status?: string | null;
  status?: string;
  pet_photo_url?: string | null;
};

type OccupancyResponse = {
  location_id: string;
  from: string;
  to: string;
  days: string[];
  spaces: { id: string; name: string; space_class: string; capacity: number }[];
  cells: Record<string, Record<string, OccupancyCell[]>>;
};

type HotelSpace = {
  id: string;
  name: string;
  space_class: string;
  capacity: number;
  night_price: number;
};

type PetOption = {
  id: string;
  name: string;
  breed?: string | null;
  owners?: { full_name?: string | null } | null;
};

/** Producto comercial B (UI); API sigue overnight|daycare hasta corte pack. */
type ProductKind = "colegio" | "noche" | "pack";
type ServiceKind = "overnight" | "daycare";
type PeriodUnit = "day" | "week" | "fortnight" | "month";
const PERIOD_LABEL: Record<Exclude<PeriodUnit, "day">, string> = {
  week: "semana",
  fortnight: "quincena",
  month: "plan mes",
};
type PickupMode = "business_both" | "owner_both" | "business_drop_owner_pick";

type ReservationDraft = {
  spaceId: string;
  startsOn: string;
  endsOn: string;
  serviceKind: ServiceKind;
  productKind?: ProductKind;
};

function dayHeading(iso: string, index: number): string {
  const dayNum = iso.slice(8);
  const label = DAY_SHORT[index] ?? DAY_SHORT[0];
  return `${label} ${dayNum}`;
}

function cellClass(kind: string): string {
  if (kind === "overnight") return "bg-sky-100 text-sky-900";
  if (kind === "daycare") return "bg-teal-100 text-teal-900";
  if (kind === "block") return "bg-slate-100 text-slate-700";
  return "text-muted-foreground";
}

function cellLabel(entries: OccupancyCell[]): string {
  return hotelCellPetsLine(entries);
}

const PICKUP_LABELS: Record<PickupMode, string> = {
  business_both: "Incluye traslado (ida y vuelta)",
  owner_both: "Sin traslado: el dueño trae y retira",
  business_drop_owner_pick: "Ida con traslado · vuelta el dueño",
};

function productToService(kind: ProductKind): ServiceKind {
  return kind === "colegio" ? "daycare" : "overnight";
}

function draftToProduct(draft: ReservationDraft | null): ProductKind {
  if (draft?.productKind) return draft.productKind;
  if (draft?.serviceKind === "daycare") return "colegio";
  return "noche";
}

function NewReservationDialog({
  open,
  onOpenChange,
  locationId,
  draft,
  spaces,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  locationId: string;
  draft: ReservationDraft | null;
  spaces: HotelSpace[];
}) {
  const qc = useQueryClient();
  const [spaceId, setSpaceId] = useState(draft?.spaceId ?? "");
  const [product, setProduct] = useState<ProductKind>(draftToProduct(draft));
  const [startsOn, setStartsOn] = useState(draft?.startsOn ?? ymd(new Date()));
  const [endsOn, setEndsOn] = useState(draft?.endsOn ?? ymd(new Date()));
  const [petQ, setPetQ] = useState("");
  const [petId, setPetId] = useState("");
  const [petLabel, setPetLabel] = useState("");
  const [periodUnit, setPeriodUnit] = useState<PeriodUnit>("day");
  const [planProductId, setPlanProductId] = useState("");
  const [pickupMode, setPickupMode] = useState<PickupMode>("business_both");
  const [pickupLocText, setPickupLocText] = useState("");
  const [pickupLocUrl, setPickupLocUrl] = useState("");
  const [note, setNote] = useState("");

  const pricingQ = useQuery({
    queryKey: ["hotel-pricing"],
    enabled: open,
    queryFn: () =>
      api<{ prices: Record<string, number> }>("/hotel/pricing"),
  });
  const prices = pricingQ.data?.prices;

  const planQ = useQuery({
    queryKey: ["hotel-plan-activo", petId],
    enabled: open && !!petId,
    queryFn: () =>
      api<{
        has_active_plan: boolean;
        plan_activo: { product_name?: string; kind?: string } | null;
        tariffs: { noche: number; pack: number };
      }>(`/hotel/pets/${encodeURIComponent(petId)}/plan-activo`),
  });
  const hasPlan = !!planQ.data?.has_active_plan;

  // Planes mensuales de colegio (fuente única en Tarifas → Colegio). Solo activos.
  const colegioPlansQ = useQuery({
    queryKey: ["hotel-plan-products", "active"],
    enabled: open && product === "colegio",
    queryFn: () =>
      api<{ items: PlanProduct[] }>("/hotel/plan-products?kind=colegio_mensual"),
  });
  const colegioPlans = colegioPlansQ.data?.items ?? [];
  const selectedPlan = colegioPlans.find((p) => p.id === planProductId);

  useEffect(() => {
    if (!open || !draft) return;
    setSpaceId(draft.spaceId);
    setStartsOn(draft.startsOn);
    setEndsOn(draft.endsOn);
    setProduct(draftToProduct(draft));
    setPetId("");
    setPetLabel("");
    setPetQ("");
    setNote("");
    setPickupMode("business_both");
    setPickupLocText("");
    setPickupLocUrl("");
    setPeriodUnit("day");
    setPlanProductId("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, draft?.spaceId, draft?.startsOn, draft?.endsOn, draft?.serviceKind, draft?.productKind]);

  const needle = petQ.trim();
  const petsQ = useQuery({
    queryKey: ["pets-pick-hotel", needle],
    enabled: open && needle.length >= 2,
    queryFn: () =>
      api<{ items: PetOption[] }>(
        `/pets?q=${encodeURIComponent(needle)}&limit=30`,
      ),
  });
  const pets = petsQ.data?.items ?? [];
  const selectedSpace = spaces.find((s) => s.id === spaceId);

  const tariffLine = (() => {
    if (!prices) return null;
    if (product === "colegio") {
      if (periodUnit !== "day") {
        return selectedPlan
          ? {
              label: `Cobro plano del período (${PERIOD_LABEL[periodUnit]})`,
              amount: periodChargePreview(periodUnit, selectedPlan.price),
            }
          : { label: "Elegí un plan mensual", amount: undefined };
      }
      return { label: "Tarifa colegio (1 día)", amount: prices.colegio_dia };
    }
    if (product === "pack") {
      const amount = hasPlan
        ? planQ.data?.tariffs.pack ?? prices.pack_mat ?? prices.pack
        : prices.pack;
      return {
        label: hasPlan ? "Tarifa pack matriculado" : "Tarifa pack día+noche",
        amount,
      };
    }
    const amount = hasPlan
      ? planQ.data?.tariffs.noche ?? prices.noche_mat ?? prices.noche
      : prices.noche;
    return {
      label: hasPlan ? "Tarifa noche matriculado" : "Tarifa solo noche",
      amount,
    };
  })();

  const createMut = useMutation({
    mutationFn: async () => {
      if (!spaceId) throw new Error("Elegí una habitación");
      if (!petId) throw new Error("Elegí una mascota (buscá con al menos 2 letras)");
      if (!startsOn || !endsOn) throw new Error("Completá las fechas");
      if (product === "colegio" && periodUnit !== "day" && !planProductId) {
        throw new Error("Elegí un plan mensual");
      }
      const service_kind = productToService(product);
      const body: Record<string, unknown> = {
        space_id: spaceId,
        pet_id: petId,
        service_kind,
        product,
        starts_on: startsOn,
        ends_on: endsOn,
        location_id: locationId || null,
        note: note.trim() || null,
        pickup_mode: product === "noche" ? null : pickupMode,
        pickup_location_text: product === "noche" ? null : pickupLocText.trim() || null,
        pickup_location_url: product === "noche" ? null : pickupLocUrl.trim() || null,
      };
      if (service_kind === "overnight") {
        // Servidor aplica matriculado; no enviar precio cliente
      } else {
        // El precio lo fija el servidor (día suelto desde Tarifas; período desde el plan).
        body.period_unit = periodUnit;
        if (periodUnit !== "day") body.plan_product_id = planProductId;
      }
      return api("/hotel/reservations", { method: "POST", body });
    },
    onSuccess: async () => {
      await qc.refetchQueries({ queryKey: ["hotel-occupancy"] });
      toast.success("Reserva creada · la parrilla se actualizó");
      onOpenChange(false);
    },
    onError: (e) => {
      toast.error(e instanceof Error ? e.message : "No se pudo crear la reserva");
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle>Nueva reserva</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          Producto y precio según tarifas (no editables acá).
        </p>

        <fieldset className="mt-3 space-y-2">
          <legend className="text-sm font-medium">Producto</legend>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Producto">
            {(
              [
                ["colegio", "Colegio"],
                ["noche", "Solo noche"],
                ["pack", "Pack día+noche"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={product === id}
                className={`rounded-lg px-3 py-2 text-sm font-semibold ${
                  product === id ? "bg-primary/15 text-primary" : "border bg-background"
                }`}
                onClick={() => setProduct(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>

        <label className="mt-3 block text-sm font-medium">
          Habitación
          <select
            className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm"
            value={spaceId}
            onChange={(e) => setSpaceId(e.target.value)}
          >
            <option value="">Seleccioná…</option>
            {spaces.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} · hasta {s.capacity} mascota{s.capacity === 1 ? "" : "s"}
              </option>
            ))}
          </select>
        </label>
        {selectedSpace ? (
          <p className="mt-1 text-xs text-muted-foreground">
            {selectedSpace.space_class === "shared" ? "Compartida" : "Individual"}
          </p>
        ) : null}

        {product === "colegio" && periodUnit === "month" ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Inicio del plan mensual.
          </p>
        ) : (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <label className="block text-sm font-medium">
              Desde
              <input
                type="date"
                className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm"
                value={startsOn}
                onChange={(e) => setStartsOn(e.target.value)}
              />
            </label>
            <label className="block text-sm font-medium">
              Hasta
              <input
                type="date"
                className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm"
                value={endsOn}
                onChange={(e) => setEndsOn(e.target.value)}
              />
            </label>
          </div>
        )}

        {product === "colegio" ? (
          <label className="mt-3 block text-sm font-medium">
            Modalidad colegio
            <select
              className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm"
              value={periodUnit}
              onChange={(e) => setPeriodUnit(e.target.value as PeriodUnit)}
            >
              <option value="day">Día suelto</option>
              <option value="week">Semana</option>
              <option value="fortnight">Quincena</option>
              <option value="month">Plan mes</option>
            </select>
          </label>
        ) : null}

        {product === "colegio" && periodUnit !== "day" ? (
          <label className="mt-3 block text-sm font-medium">
            Plan mensual
            <select
              className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm"
              value={planProductId}
              onChange={(e) => setPlanProductId(e.target.value)}
              aria-describedby="hotel-plan-help"
            >
              <option value="">
                {colegioPlansQ.isLoading ? "Cargando planes…" : "Elegí un plan…"}
              </option>
              {colegioPlans.map((p) => (
                <option key={p.id} value={p.id}>
                  {planOptionLabel(p)}
                </option>
              ))}
            </select>
            <span id="hotel-plan-help" className="mt-1 block text-xs font-normal text-muted-foreground">
              {colegioPlansQ.isSuccess && colegioPlans.length === 0
                ? "No hay planes activos. Un admin los crea en Tarifas → Colegio."
                : "Semana = ¼ y quincena = ½ del precio mensual; cobro plano, no por día asistido."}
            </span>
          </label>
        ) : null}

        <label className="mt-3 block text-sm font-medium" htmlFor="hotel-pet-search">
          Mascota
          <input
            id="hotel-pet-search"
            className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm"
            value={petId ? petLabel : petQ}
            onChange={(e) => {
              setPetId("");
              setPetLabel("");
              setPetQ(e.target.value);
            }}
            placeholder="Escribí 2+ letras (nombre o dueño)…"
            autoComplete="off"
            aria-controls="hotel-pet-results"
            aria-autocomplete="list"
          />
        </label>
        <div className="sr-only" aria-live="polite">
          {!petId && needle.length >= 2
            ? petsQ.isLoading
              ? "Buscando mascotas"
              : !pets.length
                ? "Sin resultados. Podés crear la mascota."
                : `${pets.length} resultado${pets.length === 1 ? "" : "s"}`
            : ""}
        </div>
        {petId ? (
          <div className="mt-1 space-y-1">
            <p className="text-xs text-muted-foreground">
              Elegida: {petLabel}.{" "}
              <button
                type="button"
                className="underline"
                onClick={() => {
                  setPetId("");
                  setPetLabel("");
                  setPetQ("");
                }}
              >
                Cambiar
              </button>
            </p>
            <div aria-live="polite">
              {planQ.isLoading ? (
                <p className="text-xs text-muted-foreground">Revisando plan…</p>
              ) : hasPlan ? (
                <p className="rounded-lg border border-primary/30 bg-primary/10 px-2 py-1.5 text-xs font-medium text-primary">
                  Plan vigente
                  {planQ.data?.plan_activo?.product_name
                    ? `: ${planQ.data.plan_activo.product_name}`
                    : ""}{" "}
                  · tarifa matriculado
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">Sin plan activo · tarifa lista</p>
              )}
            </div>
          </div>
        ) : null}
        {!petId && needle.length > 0 && needle.length < 2 ? (
          <p className="mt-1 text-xs text-muted-foreground">Seguí escribiendo…</p>
        ) : null}
        {!petId && needle.length >= 2 ? (
          <ul
            id="hotel-pet-results"
            className="mt-2 max-h-40 space-y-1 overflow-y-auto rounded-lg border p-1"
            role="listbox"
            aria-label="Resultados de mascotas"
          >
            {petsQ.isLoading ? (
              <li className="px-2 py-1 text-xs text-muted-foreground">Buscando…</li>
            ) : !pets.length ? (
              <li className="px-2 py-1.5 text-sm">
                <span className="text-muted-foreground">Sin resultados. </span>
                <Link
                  to="/panel/mascotas"
                  search={{ alta: true, from: "agenda" }}
                  className="font-semibold text-primary underline"
                >
                  Crear
                </Link>
              </li>
            ) : (
              pets.map((p) => {
                const owner = p.owners?.full_name?.trim() || "Sin dueño";
                const line = `${p.name} · ${owner}`;
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      className="w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
                      onClick={() => {
                        setPetId(p.id);
                        setPetLabel(line);
                        setPetQ("");
                      }}
                    >
                      <span className="font-medium">{p.name}</span>
                      <span className="block text-xs text-muted-foreground">Dueño: {owner}</span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        ) : null}

        {tariffLine ? (
          <p
            className="mt-3 rounded-xl border bg-muted/40 px-3 py-2 text-sm"
            aria-live="polite"
          >
            <span className="text-muted-foreground">{tariffLine.label}: </span>
            {tariffLine.amount == null ? null : (
              <strong className="tabular-nums">
                $
                {Number(tariffLine.amount).toLocaleString("es-CO", {
                  maximumFractionDigits: 0,
                })}
              </strong>
            )}
            <span className="mt-0.5 block text-xs text-muted-foreground">
              Precio de tarifas (servidor; no editable acá).
            </span>
          </p>
        ) : (
          <p className="mt-3 text-xs text-muted-foreground">Cargando tarifas…</p>
        )}

        {product === "noche" ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Solo noche no incluye traslado: el dueño trae y retira a la mascota.
          </p>
        ) : (
          <>
          <label className="mt-3 block text-sm font-medium">
            Traslado
            <select
              className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm"
              value={pickupMode}
              onChange={(e) => setPickupMode(e.target.value as PickupMode)}
            >
              {(Object.keys(PICKUP_LABELS) as PickupMode[]).map((m) => (
                <option key={m} value={m}>
                  {PICKUP_LABELS[m]}
                </option>
              ))}
            </select>
          </label>
          <label className="mt-2 block text-sm font-medium" htmlFor="hotel-pickup-text">
            Ubicación (texto)
            <input
              id="hotel-pickup-text"
              name="pickup_location_text"
              className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm"
              value={pickupLocText}
              onChange={(e) => setPickupLocText(e.target.value)}
              placeholder="Dirección o punto de recogida"
              autoComplete="street-address"
              maxLength={500}
            />
          </label>
          <label className="mt-2 block text-sm font-medium" htmlFor="hotel-pickup-url">
            Link de mapa
            <input
              id="hotel-pickup-url"
              name="pickup_location_url"
              type="url"
              inputMode="url"
              className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm"
              value={pickupLocUrl}
              onChange={(e) => setPickupLocUrl(e.target.value)}
              placeholder="https://…"
              autoComplete="url"
              maxLength={500}
            />
          </label>
          <p className="mt-1 text-xs text-muted-foreground">
            Por defecto incluye transporte. Si el dueño cambia el retiro después, no hay reembolso
            (política de contrato).
          </p>
          </>
        )}

        <label className="mt-3 block text-sm font-medium">
          Nota
          <textarea
            className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={1000}
          />
        </label>

        {createMut.isError ? (
          <p className="mt-3 text-sm text-destructive" role="alert">
            {(createMut.error as Error).message || "No se pudo crear la reserva"}
          </p>
        ) : null}

        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={createMut.isPending}
            onClick={() => createMut.mutate()}
          >
            {createMut.isPending ? "Guardando…" : "Confirmar reserva"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

type HoyGuest = {
  spaceId: string;
  spaceName: string;
  cell: OccupancyCell;
};

type CheckoutFolioLine = {
  concept: string;
  quantity: number;
  unit_price: number;
  kind?: string;
};

type CheckoutResult = {
  stay_id: string;
  sale_id: string;
  total: number;
  folio: CheckoutFolioLine[];
  pet_count?: number;
  already?: boolean;
};

export function HotelOccupancy() {
  const { user } = useRouteContext({ from: "/_authenticated" });
  const canVentas = canAccessPath(user?.role, "/panel/ventas", user?.modules);
  const qc = useQueryClient();
  const today = ymd(new Date());
  const [anchor, setAnchor] = useState(() => startOfWeekMonday(new Date()));
  const from = ymd(anchor);
  const [locationId, setLocationId] = useState<string>("");
  const [reserveOpen, setReserveOpen] = useState(false);
  const [draft, setDraft] = useState<ReservationDraft | null>(null);
  const [checkInFor, setCheckInFor] = useState<HoyGuest | null>(null);
  const [diaryStay, setDiaryStay] = useState<{ stayId: string; petName: string } | null>(null);
  const [diaryNote, setDiaryNote] = useState("");
  const [diaryType, setDiaryType] = useState("note");
  const [handedName, setHandedName] = useState("");
  const [pickupName, setPickupName] = useState("");
  const [checkoutResult, setCheckoutResult] = useState<CheckoutResult | null>(null);
  const [checkoutPetLabel, setCheckoutPetLabel] = useState("");

  const locations = useQuery({ queryKey: ["locations"], queryFn: getLocations });
  const locs = locations.data?.items ?? [];
  const activeLocation = locationId || locs.find((l) => l.is_primary)?.id || locs[0]?.id || "";

  const occupancy = useQuery({
    queryKey: ["hotel-occupancy", from, activeLocation],
    enabled: !!activeLocation,
    queryFn: async () => {
      const q = new URLSearchParams({ from, days: "7" });
      if (activeLocation) q.set("location_id", activeLocation);
      return api<OccupancyResponse>(`/hotel/occupancy?${q}`);
    },
  });

  const spacesQ = useQuery({
    queryKey: ["hotel-spaces", activeLocation],
    enabled: !!activeLocation,
    queryFn: async () => {
      const q = new URLSearchParams();
      if (activeLocation) q.set("location_id", activeLocation);
      return api<{ items: HotelSpace[] }>(`/hotel/spaces?${q}`);
    },
  });
  const spaces = spacesQ.data?.items ?? [];

  const events = useQuery({
    queryKey: ["hotel-stay-events", diaryStay?.stayId],
    enabled: !!diaryStay?.stayId,
    queryFn: () =>
      api<{ events: { id: string; event_type: string; note?: string }[] }>(
        `/hotel/stays/${encodeURIComponent(diaryStay!.stayId)}/events`,
      ),
  });

  const hotelHours = useQuery({
    queryKey: ["hotel-pricing-hours"],
    queryFn: () =>
      api<{
        hours: {
          hotel_check_in: string;
          hotel_check_out: string;
          colegio_in: string;
          colegio_out: string;
        };
      }>("/hotel/pricing"),
    staleTime: 60_000,
  });

  const data = occupancy.data;
  const errorMsg =
    occupancy.error instanceof Error
      ? occupancy.error.message
      : occupancy.isError
        ? "No se pudo cargar la ocupación"
        : null;

  const weekTitle = useMemo(() => weekRangeLabel(anchor), [anchor]);

  const todayGuests = useMemo(() => {
    if (!data) return [] as HoyGuest[];
    const out: HoyGuest[] = [];
    for (const space of data.spaces) {
      const dayCells = data.cells[space.id]?.[today] ?? [];
      for (const cell of dayCells) {
        if (cell.kind === "overnight" || cell.kind === "daycare") {
          out.push({ spaceId: space.id, spaceName: space.name, cell });
        }
      }
    }
    return out;
  }, [data, today]);

  const invalidate = async () => {
    await qc.invalidateQueries({ queryKey: ["hotel-occupancy"] });
    await qc.invalidateQueries({ queryKey: ["hotel-stay-events"] });
  };

  const checkIn = useMutation({
    mutationFn: async () => {
      const reservationId = checkInFor?.cell.reservation_id;
      if (!reservationId) throw new Error("Sin reserva");
      const pickup_people = pickupName.trim()
        ? [{ name: pickupName.trim() }]
        : [];
      return api(`/hotel/reservations/${encodeURIComponent(reservationId)}/check-in`, {
        method: "POST",
        body: {
          handed_over_by_name: handedName.trim() || null,
          pickup_people,
        },
      });
    },
    onSuccess: async () => {
      setCheckInFor(null);
      setHandedName("");
      setPickupName("");
      await invalidate();
    },
  });

  const acceptConsent = useMutation({
    mutationFn: async () => {
      const petId = checkInFor?.cell.pet_id;
      if (!petId) throw new Error("Sin mascota");
      return api("/hotel/consents/accept", {
        method: "POST",
        body: { pet_id: petId, note: "Aceptación staff en ingreso" },
      });
    },
    onSuccess: () => {
      checkIn.reset();
    },
  });

  const checkout = useMutation({
    mutationFn: (stayId: string) =>
      api<CheckoutResult>(`/hotel/stays/${encodeURIComponent(stayId)}/checkout`, {
        method: "POST",
        body: { payment_method: "efectivo" },
      }),
    onSuccess: async (data) => {
      setCheckoutResult(data);
      await invalidate();
      await qc.invalidateQueries({ queryKey: ["hotel-reception-open"] });
    },
  });

  const cancelRes = useMutation({
    mutationFn: (reservationId: string) =>
      api(`/hotel/reservations/${encodeURIComponent(reservationId)}/cancel`, {
        method: "POST",
        body: {},
      }),
    onSuccess: invalidate,
  });

  const addEvent = useMutation({
    mutationFn: async () => {
      if (!diaryStay) throw new Error("Sin estadía");
      const body: Record<string, unknown> = {
        event_type: diaryType,
        note: diaryNote.trim() || null,
      };
      if (diaryType === "attendance") {
        body.attendance_on = today;
        body.attended = true;
      }
      return api(`/hotel/stays/${encodeURIComponent(diaryStay.stayId)}/events`, {
        method: "POST",
        body,
      });
    },
    onSuccess: async () => {
      setDiaryNote("");
      await invalidate();
    },
  });

  const shiftWeek = (delta: number) => {
    setAnchor((prev) => startOfWeekMonday(addDays(prev, delta * 7)));
  };

  const openReserve = (partial?: Partial<ReservationDraft>) => {
    const firstSpace = spaces[0]?.id || data?.spaces?.[0]?.id || "";
    setDraft({
      spaceId: partial?.spaceId || firstSpace,
      startsOn: partial?.startsOn || from,
      endsOn: partial?.endsOn || partial?.startsOn || from,
      serviceKind: partial?.serviceKind || "overnight",
    });
    setReserveOpen(true);
  };

  return (
    <AppShell
      title="Ocupación"
      subtitle={
        hotelHours.isSuccess && hotelHours.data?.hours
          ? `Hotel · ${weekTitle} · In ${hotelHours.data.hours["hotel_check_in"]} · Out ${hotelHours.data.hours["hotel_check_out"]} · Colegio ${hotelHours.data.hours["colegio_in"]}–${hotelHours.data.hours["colegio_out"]}`
          : `Hotel · ${weekTitle}`
      }
    >
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex items-center rounded-2xl border border-border/70 bg-card p-1 shadow-soft">
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 rounded-xl"
            onClick={() => shiftWeek(-1)}
            aria-label="Semana anterior"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            className="h-9 rounded-xl px-3 text-sm font-medium"
            onClick={() => setAnchor(startOfWeekMonday(new Date()))}
          >
            Hoy
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 rounded-xl"
            onClick={() => shiftWeek(1)}
            aria-label="Semana siguiente"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <label className="text-sm text-muted-foreground" htmlFor="hotel-sede">
          Sede
        </label>
        <select
          id="hotel-sede"
          className="rounded-lg border bg-background px-2 py-1.5 text-sm"
          value={activeLocation}
          onChange={(e) => setLocationId(e.target.value)}
        >
          {locs.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
        <Button
          type="button"
          className="ml-auto rounded-xl"
          disabled={!spaces.length && !data?.spaces?.length}
          onClick={() => openReserve()}
        >
          Nueva reserva
        </Button>
      </div>

      <HotelRequests locationId={activeLocation} />

      {errorMsg ? (
        <p className="mb-3 text-sm text-destructive" role="alert">
          {errorMsg}
        </p>
      ) : null}

      {occupancy.isLoading ? (
        <p className="text-sm text-muted-foreground">Cargando ocupación…</p>
      ) : !data?.spaces?.length ? (
        <Empty message="Sin habitaciones. Configuralas en Hotel → Habitaciones." />
      ) : (
        <div className="grid gap-4 xl:grid-cols-[1fr_16rem]">
          <div
            className="overflow-x-auto rounded-xl border bg-card"
            role="region"
            aria-label="Ocupación por habitación y día"
          >
            <table className="min-w-[720px] w-full border-collapse text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-left text-muted-foreground">
                  <th scope="col" className="sticky left-0 z-[1] bg-[color-mix(in_oklab,var(--muted)_40%,var(--card))] px-3 py-2 font-semibold shadow-[1px_0_0_var(--border)]">
                    Habitación
                  </th>
                  {data.days.map((d, i) => {
                    const isToday = d === today;
                    return (
                      <th
                        key={d}
                        scope="col"
                        className={`px-2 py-2 text-center text-[11px] font-bold tracking-wide ${
                          isToday ? "bg-primary/10 text-primary" : ""
                        }`}
                      >
                        {dayHeading(d, i)}
                        {isToday ? " · hoy" : ""}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {data.spaces.map((space) => (
                  <tr key={space.id} className="border-b last:border-0">
                    <th
                      scope="row"
                      className="sticky left-0 z-[1] bg-card px-3 py-2 text-left font-semibold shadow-[1px_0_0_var(--border)]"
                    >
                      {space.name}
                      <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
                        hasta {space.capacity} mascota{space.capacity === 1 ? "" : "s"}
                      </span>
                    </th>
                    {data.days.map((d, i) => {
                      const entries = data.cells?.[space.id]?.[d] ?? [];
                      const guestEntries = entries.filter(
                        (e) => e.kind === "overnight" || e.kind === "daycare",
                      );
                      const guests = guestEntries.length;
                      const kind = entries[0]?.kind || "free";
                      const label = cellLabel(entries);
                      const a11y = `${space.name}, ${dayHeading(d, i)}, ${label}${
                        guests > 1 ? `, cupo ${guests}/${space.capacity}` : ""
                      }`;
                      const isFree = !entries.length;
                      const canAddMore =
                        guests > 0 &&
                        guests < space.capacity &&
                        (kind === "overnight" || kind === "daycare");
                      const isToday = d === today;
                      return (
                        <td
                          key={d}
                          className={`px-1.5 py-1.5 align-top ${isToday ? "bg-primary/5" : ""}`}
                        >
                          {isFree ? (
                            <button
                              type="button"
                              className="flex min-h-[5.5rem] w-full items-start rounded-xl border border-dashed border-border/80 bg-transparent px-2.5 py-2 text-left text-xs font-semibold text-muted-foreground hover:ring-2 hover:ring-primary/30"
                              aria-label={`${a11y}. Nueva reserva`}
                              onClick={() =>
                                openReserve({
                                  spaceId: space.id,
                                  startsOn: d,
                                  endsOn: d,
                                })
                              }
                            >
                              Libre
                            </button>
                          ) : kind === "overnight" || kind === "daycare" ? (
                            <div
                              className="flex min-h-[5.5rem] flex-col gap-1.5"
                              aria-label={a11y}
                            >
                              {guestEntries.map((entry) => {
                                const photo = entry.pet_photo_url
                                  ? resolveMediaUrl(entry.pet_photo_url)
                                  : null;
                                const pet = hotelCellPetLine(entry);
                                const owner = hotelCellOwnerLine(entry);
                                const initial = (pet || "?").slice(0, 1).toUpperCase();
                                return (
                                  <div
                                    key={
                                      entry.reservation_id ||
                                      entry.stay_id ||
                                      `${entry.pet_id}-${entry.pet_name}`
                                    }
                                    className={`grid grid-cols-[2rem_1fr] items-center gap-1.5 rounded-xl px-1.5 py-1.5 ${cellClass(entry.kind)}`}
                                  >
                                    <div className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-lg bg-white/55 text-[10px] font-bold">
                                      {photo ? (
                                        <img
                                          src={photo}
                                          alt=""
                                          className="h-full w-full object-cover"
                                        />
                                      ) : (
                                        initial
                                      )}
                                    </div>
                                    <div className="min-w-0 leading-tight">
                                      {owner ? (
                                        <p className="truncate text-[10px] font-medium opacity-85">
                                          {owner}
                                        </p>
                                      ) : null}
                                      <p className="truncate text-[13px] font-bold">{pet}</p>
                                      {entry.status === "pending" ? (
                                        <p className="text-[10px] font-medium">Por confirmar</p>
                                      ) : null}
                                    </div>
                                  </div>
                                );
                              })}
                              {canAddMore ? (
                                <button
                                  type="button"
                                  className="self-start px-0.5 text-[11px] font-semibold text-primary underline underline-offset-2"
                                  aria-label={`Agregar mascota en ${space.name}, ${dayHeading(d, i)}`}
                                  onClick={() =>
                                    openReserve({
                                      spaceId: space.id,
                                      startsOn: d,
                                      endsOn: d,
                                      serviceKind: kind === "daycare" ? "daycare" : "overnight",
                                      productKind: kind === "daycare" ? "colegio" : "noche",
                                    })
                                  }
                                >
                                  + Agregar ({guests}/{space.capacity})
                                </button>
                              ) : null}
                            </div>
                          ) : (
                            <div
                              className={`flex min-h-[5.5rem] items-start rounded-xl px-2.5 py-2 text-xs font-semibold ${cellClass(kind)}`}
                              role="status"
                              aria-label={a11y}
                            >
                              {label}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <aside className="space-y-3" aria-label={`Hoy ${today}`}>
            <h2 className="font-display text-base font-semibold text-primary">Hoy · {today}</h2>
            <p className="text-[11px] leading-snug text-muted-foreground">
              Operativa del día (por ingresar / en casa). Misma gente que la columna «hoy»; no es
              lista de retiro.
            </p>
            {!todayGuests.length ? (
              <p className="text-sm text-muted-foreground">Sin mascotas para hoy en esta sede.</p>
            ) : (
              todayGuests.map((guest) => {
                const { cell, spaceName } = guest;
                const inHouse = Boolean(cell.stay_id) && cell.stay_status === "in_house";
                const toConfirm = cell.status === "pending";
                const canEnter = Boolean(cell.reservation_id) && !cell.stay_id && !toConfirm;
                const photo = cell.pet_photo_url ? resolveMediaUrl(cell.pet_photo_url) : null;
                const petLabel = cell.pet_name || "Mascota";
                return (
                  <div
                    key={`${cell.reservation_id}-${spaceName}`}
                    className="rounded-2xl border border-border/70 bg-card p-3 shadow-soft"
                  >
                    <div className="flex gap-2">
                      <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-muted">
                        {photo ? (
                          <img
                            src={photo}
                            alt={`Foto de ${petLabel}`}
                            className="h-full w-full object-cover"
                          />
                        ) : null}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{petLabel}</p>
                        <p className="text-xs text-muted-foreground">
                          Dueño: {cell.owner_name?.trim() || "—"}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {spaceName} · {cell.kind === "daycare" ? "Colegio" : "Noche"}
                          {inHouse
                            ? " · En casa"
                            : toConfirm
                              ? " · Por confirmar"
                              : canEnter
                                ? " · Por ingresar"
                                : ""}
                        </p>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {canEnter ? (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            className="rounded-xl"
                            onClick={() => {
                              setHandedName("");
                              setPickupName("");
                              setCheckInFor(guest);
                            }}
                          >
                            Ingresar
                          </Button>
                          {cell.reservation_id ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="rounded-xl text-destructive"
                              disabled={cancelRes.isPending}
                              onClick={() => {
                                if (
                                  window.confirm(
                                    `¿Cancelar la reserva de ${petLabel}? Se libera el cupo.`,
                                  )
                                ) {
                                  cancelRes.mutate(cell.reservation_id!);
                                }
                              }}
                            >
                              Cancelar
                            </Button>
                          ) : null}
                        </>
                      ) : null}
                      {inHouse && cell.stay_id ? (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            className="rounded-xl"
                            onClick={() =>
                              setDiaryStay({ stayId: cell.stay_id!, petName: petLabel })
                            }
                          >
                            Diario
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="rounded-xl"
                            disabled={checkout.isPending}
                            onClick={() => {
                              if (
                                !window.confirm(
                                  `¿Registrar el egreso de ${petLabel}? Se cierra la estadía hoy y se genera la venta del folio (según las fechas reservadas) para cobrar en Ventas. No se deshace desde acá.`,
                                )
                              ) {
                                return;
                              }
                              setCheckoutPetLabel(petLabel);
                              checkout.mutate(cell.stay_id!);
                            }}
                          >
                            Egreso
                          </Button>
                        </>
                      ) : null}
                    </div>
                    {checkout.isError ? (
                      <p className="mt-1 text-xs text-destructive" role="alert">
                        {(checkout.error as Error)?.message || "No se pudo hacer el egreso."}
                      </p>
                    ) : null}
                    {cancelRes.isError ? (
                      <p className="mt-1 text-xs text-destructive" role="alert">
                        {(cancelRes.error as Error)?.message || "No se pudo cancelar."}
                      </p>
                    ) : null}
                  </div>
                );
              })
            )}
            <p className="text-xs text-muted-foreground">
              {canVentas ? (
                <>
                  Cobro en{" "}
                  <Link to="/panel/ventas" className="underline underline-offset-2">
                    Ventas
                  </Link>
                  .
                </>
              ) : (
                "El cobro lo hace quien tiene Ventas."
              )}
            </p>
          </aside>
        </div>
      )}

      <NewReservationDialog
        open={reserveOpen}
        onOpenChange={setReserveOpen}
        locationId={activeLocation}
        draft={draft}
        spaces={spaces.length ? spaces : (data?.spaces ?? []).map((s) => ({ ...s, night_price: 0 }))}
      />

      <Dialog open={!!checkInFor} onOpenChange={(open) => !open && setCheckInFor(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              Ingreso · {checkInFor?.cell.pet_name} · {checkInFor?.spaceName}
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <p className="text-sm text-muted-foreground">
              Dueño: {checkInFor?.cell.owner_name?.trim() || "—"}
            </p>
            <label className="block text-sm">
              <span className="text-muted-foreground">Quién entrega</span>
              <input
                className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
                value={handedName}
                onChange={(e) => setHandedName(e.target.value)}
              />
            </label>
            <label className="block text-sm">
              <span className="text-muted-foreground">Autorizado a retirar</span>
              <input
                className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
                value={pickupName}
                onChange={(e) => setPickupName(e.target.value)}
              />
            </label>
            {checkIn.isError ? (
              <div id="hotel-checkin-consent-alert" className="space-y-2" role="alert">
                <p className="text-sm text-destructive">
                  {(checkIn.error as Error)?.message || "No se pudo ingresar."}
                </p>
                {String((checkIn.error as Error)?.message || "").includes(
                  "consentimiento",
                ) ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="rounded-xl"
                    disabled={acceptConsent.isPending || !checkInFor?.cell.pet_id}
                    onClick={() =>
                      acceptConsent.mutate(undefined, {
                        onSuccess: () => checkIn.mutate(),
                      })
                    }
                  >
                    {acceptConsent.isPending
                      ? "Registrando…"
                      : "Registrar consentimiento e ingresar"}
                  </Button>
                ) : null}
              </div>
            ) : null}
            <Button
              type="button"
              className="rounded-xl"
              disabled={
                checkIn.isPending ||
                (checkIn.isError &&
                  String((checkIn.error as Error)?.message || "").includes("consentimiento"))
              }
              aria-describedby={
                checkIn.isError ? "hotel-checkin-consent-alert" : undefined
              }
              onClick={() => checkIn.mutate()}
            >
              {checkIn.isPending ? "Guardando…" : "Confirmar ingreso"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!checkoutResult}
        onOpenChange={(open) => {
          if (!open) {
            setCheckoutResult(null);
            setCheckoutPetLabel("");
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              Egreso registrado
              {checkoutPetLabel ? ` · ${checkoutPetLabel}` : ""}
            </DialogTitle>
          </DialogHeader>
          {checkoutResult ? (
            <div className="grid gap-3 text-sm" role="status" aria-live="polite">
              {checkoutResult.already ? (
                <p className="text-muted-foreground">Esta estadía ya tenía venta asociada.</p>
              ) : null}
              <ul className="space-y-1 rounded-xl border p-3">
                {(checkoutResult.folio ?? []).map((line, i) => (
                  <li key={`${line.concept}-${i}`} className="flex justify-between gap-2">
                    <span>
                      {line.concept}
                      {Number(line.quantity) !== 1 ? ` × ${line.quantity}` : ""}
                    </span>
                    <span className="tabular-nums">
                      $
                      {(
                        Number(line.quantity || 0) * Number(line.unit_price || 0)
                      ).toLocaleString("es-CO")}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="flex justify-between font-medium">
                <span>
                  Total
                  {checkoutResult.pet_count && checkoutResult.pet_count > 1
                    ? ` · ${checkoutResult.pet_count} mascotas (mismo dueño)`
                    : ""}
                </span>
                <span className="tabular-nums">
                  ${Number(checkoutResult.total || 0).toLocaleString("es-CO")}
                </span>
              </p>
              <p className="text-xs text-muted-foreground">
                Venta hotel pendiente de cobro (módulo Hotel). Seguí en Ventas: mostrador,
                Bold o comprobante + validación.
              </p>
              <div className="flex flex-wrap gap-2">
                {canVentas ? (
                  <Button asChild type="button" className="rounded-xl">
                    <Link to="/panel/ventas">Ir a Ventas</Link>
                  </Button>
                ) : (
                  <p className="text-xs text-muted-foreground">El cobro lo hace quien tiene Ventas.</p>
                )}
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-xl"
                  onClick={() => {
                    setCheckoutResult(null);
                    setCheckoutPetLabel("");
                  }}
                >
                  Cerrar
                </Button>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={!!diaryStay} onOpenChange={(open) => !open && setDiaryStay(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Diario · {diaryStay?.petName}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <label className="block text-sm">
              <span className="text-muted-foreground">Tipo</span>
              <select
                className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
                value={diaryType}
                onChange={(e) => setDiaryType(e.target.value)}
              >
                <option value="note">Nota</option>
                <option value="feeding">Comida</option>
                <option value="walk">Paseo</option>
                <option value="attendance">Asistencia (colegio hoy)</option>
                <option value="incident">Incidente</option>
              </select>
            </label>
            <label className="block text-sm">
              <span className="text-muted-foreground">Nota</span>
              <textarea
                className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
                rows={3}
                value={diaryNote}
                onChange={(e) => setDiaryNote(e.target.value)}
              />
            </label>
            {addEvent.isError ? (
              <p className="text-sm text-destructive" role="alert">
                No se pudo guardar.
              </p>
            ) : null}
            <Button
              type="button"
              className="rounded-xl"
              disabled={addEvent.isPending}
              onClick={() => addEvent.mutate()}
            >
              Agregar evento
            </Button>
            <ul className="max-h-40 space-y-1 overflow-y-auto text-sm" aria-live="polite">
              {(events.data?.events ?? []).map((ev) => (
                <li key={ev.id} className="rounded-lg border px-2 py-1">
                  {ev.event_type}
                  {ev.note ? ` — ${ev.note}` : ""}
                </li>
              ))}
            </ul>
          </div>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
