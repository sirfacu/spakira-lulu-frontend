import { pageTitle } from "@/lib/page-title";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, useNavigate, useRouteContext, useSearch } from "@tanstack/react-router";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ChevronLeft,
  ChevronRight,
  Filter,
  Minus,
  Plus,
  Pencil,
  Trash2,
  Search,
  CalendarDays,
  Clock,
  MapPin,
  FileText,
  MessageCircle,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { StatusPill, Empty } from "@/components/ui-kit";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  appointmentsQuery,
  staffQuery,
  petsQuery,
  panelServicesQuery,
  updateAppointmentStatus,
  updateAppointment,
  createAppointment,
  listAppointmentExtras,
  confirmCommercialAddonPrice,
  addAppointmentExtra,
  updateAppointmentExtra,
  deleteAppointmentExtra,
  notifyAppointmentUpdate,
  markAppointmentReady,
  getMyStaff,
  listAppointmentReschedules,
  reviewAppointmentReschedule,
  inventoryShopQuery,
  inventoryQuery,
  inventoryAtLocationQuery,
  inventoryShopAtLocationQuery,
  fetchNextAppointmentSlot,
  fetchAppointmentWhatsAppLinks,
  openAppointmentInvoice,
  getLocations,
  getBusinessHours,
  weekSlotsQuery,
  petAlreadyBooked,
  type Pet,
  type Appointment,
  type AppointmentExtra,
  type WeekSlot,
  type PetBookedConflict,
  appointmentChargeTotal,
} from "@/lib/spa-queries";
import {
  dayKey,
  shortDate,
  appointmentStatusMeta,
  statusMeta,
  normalizeStatus,
  time,
  cop,
  copRange,
  initials,
  appointmentProgress,
} from "@/lib/format";
import { requirePathAccess } from "@/lib/route-access";
import {
  AGENDA_FILTER_STATUSES,
  isVisibleOnAgenda,
  canCancelAppointment,
  editableAppointmentStatuses,
  permissionsFor,
  canFilterVeterinaryAgenda,
} from "@/lib/roles";
import { canonicalizeStaffRole, isAdminStaffJob } from "@/lib/staff-roles";
import { ClientAgenda } from "@/components/client-agenda";
import { VeterinaryWeek } from "@/components/veterinary-agenda";
import {
  agendaCreateKind,
  agendaSearchPreserveModulo,
} from "@/lib/agenda-create-kind";
import { RegisterPaymentDialog } from "@/components/register-payment-dialog";
import { FinishAppointmentDialog } from "@/components/finish-appointment-dialog";
import { MaterialEstimatePanel } from "@/components/material-estimate-panel";
import { CommercialAddonRequest } from "@/components/commercial-addon-request";
import { AntipulgasBox } from "@/components/antipulgas-box";
import { CouponApplyFields } from "@/components/coupon-apply-fields";
import { ConfirmServicePriceDialog, type VisitStartPayload } from "@/components/confirm-service-price-dialog";
import { AppointmentWhatsAppBar } from "@/components/appointment-whatsapp-bar";
import { inferMaterialRole } from "@/lib/service-material-role";
import {
  appointmentProductCatalog,
  extraSearchAllowsCustom,
  extraSearchHits,
} from "@/lib/appointment-extras-catalog";
import { appointmentOwnerChatMessage, ownerChatLinks } from "@/lib/whatsapp-link";
import {
  appointmentShowsChargedPrice,
  PENDING_SERVICE_PRICE_LABEL,
  PENDING_SERVICE_PRICE_NOTE,
} from "@/lib/service-pricing";
import { ApiError, api, resolveMediaUrl } from "@/lib/api";
import { cn } from "@/lib/utils";
import { ymd } from "@/lib/client-agenda";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { WorkingLocationBar } from "@/components/working-location-bar";
import {
  locationChrome,
  pickWorkingLocation,
  readWorkingLocationId,
  writeWorkingLocationId,
} from "@/lib/working-location";
import { es } from "react-day-picker/locale";

const ACTIVITY_SKILLS: Record<string, string[]> = {
  bano: ["groomer", "auxiliar"],
  secado: ["groomer", "auxiliar"],
  color: ["groomer", "auxiliar"],
  corte: ["groomer", "auxiliar"],
  unas: ["groomer", "auxiliar"],
  spa: ["groomer", "auxiliar"],
  cepillado: ["groomer", "auxiliar"],
  accesorios: ["groomer", "auxiliar"],
  deslanado: ["groomer", "auxiliar"],
  pulgas: ["groomer", "auxiliar"],
  oidos: ["groomer", "auxiliar"],
};

const DRAFT_EXTRA_PREFIX = "draft-";

function isDraftExtraId(id: string) {
  return id.startsWith(DRAFT_EXTRA_PREFIX);
}

function queryMatchesAntipulgas(query: string, itemName: string | null) {
  const q = query.trim().toLowerCase();
  const name = (itemName || "").trim().toLowerCase();
  if (!q || !name) return false;
  return name.includes(q) || q.includes(name);
}

function newDraftExtraId() {
  return `${DRAFT_EXTRA_PREFIX}${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function visitCareRoleFromItem(item: { name: string; category?: string }) {
  const role = inferMaterialRole({ name: item.name, category: item.category });
  return role === "medicated" || role === "dye" ? role : null;
}

function staffCoversService(
  staff: { skills?: string[]; role_title?: string | null },
  activities: string[] | undefined,
) {
  if (isAdminStaffJob(staff.role_title)) return false;
  const have = new Set(
    (staff.skills ?? []).map((s) => canonicalizeStaffRole(s) || s.toLowerCase()),
  );
  const floor = [...have].some((s) => s === "groomer" || s === "auxiliar");
  if (!floor) return false;
  const acts = activities ?? [];
  if (!acts.length) return true;
  return acts.every((a) => (ACTIVITY_SKILLS[a] ?? ["groomer", "auxiliar"]).some((sk) => have.has(sk)));
}

export const Route = createFileRoute("/_authenticated/panel/agenda")({
  beforeLoad: requirePathAccess("/panel/agenda"),
  validateSearch: (s: Record<string, unknown>) => ({
    google: typeof s.google === "string" ? s.google : undefined,
    service: typeof s.service === "string" ? s.service : undefined,
    pet: typeof s.pet === "string" ? s.pet : undefined,
    modulo: s.modulo === "veterinary" || s.modulo === "todos" ? s.modulo : undefined,
  }),
  head: () => ({
    meta: [
      { title: pageTitle("Agenda") },
      {
        name: "description",
        content: "Calendario semanal de citas de grooming con filtros por mascota, dueño y estado.",
      },
      { property: "og:title", content: pageTitle("Agenda") },
      { property: "og:description", content: "Calendario semanal de citas del spa canino." },
    ],
  }),
  component: Agenda,
});

const NEW_PET = "__new_pet__";

function startOfWeek(d: Date) {
  const copy = new Date(d);
  const diff = (copy.getDay() + 6) % 7;
  copy.setDate(copy.getDate() - diff);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function toLocalInputValue(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Fecha/hora sugerida al abrir el formulario para un día concreto. */
function defaultStartsAtForDay(day: Date) {
  const d = new Date(day);
  const today = new Date();
  if (dayKey(d) === dayKey(today)) {
    d.setHours(today.getHours() + 1, 0, 0, 0);
  } else {
    d.setHours(10, 0, 0, 0);
  }
  return toLocalInputValue(d);
}

function addDays(base: Date, n: number) {
  const d = new Date(base);
  d.setDate(d.getDate() + n);
  return d;
}

function whenAgendaLabel(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("es-CO", {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function parseClock(raw: string | undefined, fallbackHour: number) {
  const [h, m] = (raw || "").split(":").map((x) => Number.parseInt(x, 10));
  return { hour: Number.isFinite(h) ? h : fallbackHour, minute: Number.isFinite(m) ? m : 0 };
}

/** Horas de inicio de franja según apertura/cierre de ese día. */
function hourOptionsFromDay(day?: {
  is_open?: boolean;
  open_time?: string;
  close_time?: string;
} | null) {
  const fallback = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
  if (!day?.is_open) return fallback;
  const open = parseClock(day.open_time, 9);
  const close = parseClock(day.close_time, 18);
  const start = open.hour;
  const end = close.minute > 0 ? close.hour + 1 : close.hour;
  if (end <= start) return fallback;
  return Array.from({ length: Math.min(end, 24) - start }, (_, i) => start + i);
}

function hourRemainingLabel(slot?: WeekSlot | null) {
  if (!slot) return "Cupos de esta hora";
  if (slot.status === "closed") return "Fuera de horario";
  const n = Math.max(0, slot.remaining);
  if (n <= 0 || slot.status === "full") return "Sin turnos disponibles";
  return n === 1 ? "1 turno disponible" : `${n} turnos disponibles`;
}

function petOwnerLabel(p: Pet) {
  const names = (p.owners_list ?? [])
    .filter((o): o is NonNullable<typeof o> => !!o?.full_name)
    .map((o) => o.full_name);
  if (names.length) return names.join(" · ");
  return p.owners?.full_name ?? "";
}

function appointmentLocation(
  a: Appointment,
  locations: { id: string; name: string }[] = [],
): { id: string; name: string } | null {
  const raw: unknown = a.location;
  let loc: { id?: string; name?: string } | null = null;
  if (typeof raw === "string") {
    try {
      loc = JSON.parse(raw) as { id?: string; name?: string };
    } catch {
      loc = null;
    }
  } else if (raw && typeof raw === "object") {
    loc = raw as { id?: string; name?: string };
  }
  const id = String(loc?.id || a.location_id || "").trim();
  const name = (loc?.name || locations.find((x) => x.id === id)?.name || "").trim();
  if (!name) return null;
  return { id, name };
}

function chatLinksFromAppointment(a: Appointment) {
  const owners = [
    ...(a.pets?.owners_list ?? []),
    ...(a.pets?.owners ? [a.pets.owners] : []),
  ].filter((o, i, all) => o?.id && all.findIndex((x) => x?.id === o.id) === i);
  if (!owners.length && a.pets?.owners) owners.push(a.pets.owners);
  const built = ownerChatLinks(owners, (name) =>
    appointmentOwnerChatMessage({
      ownerName: name,
      petName: a.pets?.name,
      serviceName: a.services?.name,
      whenLabel: `${shortDate(a.starts_at)} ${time(a.starts_at)}`,
    }),
  );
  return {
    items: built.items,
    missing: built.missing.map((m) => (m.full_name || "").trim()).filter(Boolean),
  };
}

function Agenda() {
  const { user } = useRouteContext({ from: "/_authenticated" });
  const perms = permissionsFor(user?.role);
  if (perms.isCliente) return <ClientAgenda />;
  return <StaffAgenda />;
}

function StaffAgenda() {
  const { user } = useRouteContext({ from: "/_authenticated" });
  const perms = permissionsFor(user?.role);
  const qc = useQueryClient();
  const search = useSearch({ from: "/_authenticated/panel/agenda" });
  const navigate = useNavigate();
  const appts = useQuery(appointmentsQuery);
  const staff = useQuery({ ...staffQuery, enabled: perms.isStaff });
  const pets = useQuery(petsQuery);
  const services = useQuery(panelServicesQuery);
  const locationsQ = useQuery({ queryKey: ["locations"], queryFn: getLocations });
  const activeLocations = (locationsQ.data?.items ?? []).filter((x) => x.active);
  const myStaff = useQuery({
    queryKey: ["staff-me"],
    queryFn: getMyStaff,
    enabled: perms.isColaborador,
  });
  const [anchor, setAnchor] = useState(() => startOfWeek(new Date()));
  const [vetCreate, setVetCreate] = useState(0);
  const canSeeVeterinaryAgenda = canFilterVeterinaryAgenda(user);
  const showingVet = search.modulo === "veterinary" && canSeeVeterinaryAgenda;
  const showingAll = search.modulo === "todos" && canSeeVeterinaryAgenda;
  const vetWeek = useQuery({
    queryKey: ["veterinary", "agenda", dayKey(anchor), dayKey(addDays(anchor, 6))],
    enabled: showingAll,
    queryFn: () =>
      api<{
        items: {
          id: string;
          pet_name: string;
          owner_name: string | null;
          service_name: string;
          vet_name: string;
          starts_at: string;
          status: string;
        }[];
        exams: {
          id: string;
          pet_name: string;
          owner_name: string | null;
          exam_name: string;
          starts_at: string;
        }[];
      }>(`/veterinary/agenda?start=${dayKey(anchor)}&end=${dayKey(addDays(anchor, 6))}`),
  });
  const [q, setQ] = useState("");
  const [breed, setBreed] = useState("todas");
  const [staffId, setStaffId] = useState("todos");
  const [status, setStatus] = useState("todos");
  const [locFilter, setLocFilter] = useState(() => readWorkingLocationId() || "todas");
  const [openForm, setOpenForm] = useState(false);
  const altaRef = useRef<HTMLDivElement>(null);
  const [petId, setPetId] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [formStaffId, setFormStaffId] = useState("");
  const [formLocationId, setFormLocationId] = useState("");
  const [startsAt, setStartsAt] = useState(() => defaultStartsAtForDay(new Date()));
  const staffForForm = perms.isCliente
    ? []
    : (staff.data ?? []).filter((person) => person.attends_spa !== false);
  useEffect(() => {
    if (!activeLocations.length) return;
    const primary = activeLocations.find((x) => x.is_primary) ?? activeLocations[0];
    setFormLocationId((prev) =>
      activeLocations.some((x) => x.id === prev) ? prev : primary.id,
    );
  }, [activeLocations]);
  useEffect(() => {
    if (!activeLocations.length) return;
    setLocFilter((prev) => {
      if (prev === "todas") return prev;
      if (activeLocations.some((x) => x.id === prev)) return prev;
      return pickWorkingLocation(activeLocations, readWorkingLocationId())?.id || "todas";
    });
  }, [activeLocations]);
  useEffect(() => {
    if (!openForm) return;
    altaRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [openForm]);
  const pendingReschedules = useQuery({
    queryKey: ["appointment-reschedules", "pending"],
    queryFn: () => listAppointmentReschedules("pending"),
    enabled: perms.isAdmin,
  });
  const [notes, setNotes] = useState("");
  const [shootSelections, setShootSelections] = useState<Record<string, boolean>>({});
  const [lastWa, setLastWa] = useState<
    { owner_id?: string; full_name?: string | null; link: string }[] | null
  >(null);
  const [waMissing, setWaMissing] = useState<string[]>([]);
  const [waPetName, setWaPetName] = useState<string | null>(null);
  const [waLoading, setWaLoading] = useState(false);
  const [finishAppt, setFinishAppt] = useState<Appointment | null>(null);
  const [citaPromo, setCitaPromo] = useState<import("@/lib/spa-queries").PromoValidate | null>(null);
  const [finishCouponCode, setFinishCouponCode] = useState<string | null>(null);
  const [pricePrompt, setPricePrompt] = useState<{
    appointment: Appointment;
    mode: "status" | "save";
    nextStatus: string;
  } | null>(null);
  const [selected, setSelected] = useState<Appointment | null>(null);
  // Cobro: la ficha se cierra mientras tanto (sin modales apilados) y vuelve al terminar.
  const [payAppt, setPayAppt] = useState<Appointment | null>(null);
  const paidAtRef = useRef<string | null>(null);
  const returnFocusRef = useRef(false);
  // Cobro abierto desde la tarjeta: al cerrar se vuelve a la agenda, sin abrir la cita.
  const payFromCardRef = useRef(false);
  const payButtonRef = useRef<HTMLButtonElement>(null);
  const invoiceButtonRef = useRef<HTMLButtonElement>(null);
  const stockLocationId =
    selected?.location_id ||
    pricePrompt?.appointment.location_id ||
    finishAppt?.location_id ||
    (locFilter !== "todas" ? locFilter : "") ||
    readWorkingLocationId() ||
    activeLocations[0]?.id ||
    "";
  const shop = useQuery({
    ...(stockLocationId ? inventoryShopAtLocationQuery(stockLocationId) : inventoryShopQuery),
    enabled: perms.isStaff,
  });
  const inventoryAll = useQuery({
    ...(stockLocationId ? inventoryAtLocationQuery(stockLocationId) : inventoryQuery),
    enabled: perms.isStaff,
  });
  const [antipulgasItemId, setAntipulgasItemId] = useState<string | null>(null);
  const [antipulgasItemName, setAntipulgasItemName] = useState<string | null>(null);
  const hideAntipulgasItem = useCallback((id: string | null, name: string | null) => {
    setAntipulgasItemId(id);
    setAntipulgasItemName(name);
  }, []);
  const productCatalog = useMemo(
    () =>
      appointmentProductCatalog(inventoryAll.data ?? [], shop.data ?? [], {
        shopOnly: perms.isCliente,
      }).filter((item) => item.id !== antipulgasItemId),
    [shop.data, inventoryAll.data, perms.isCliente, antipulgasItemId],
  );
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    description: string;
    actionLabel: string;
    reasonRequired?: boolean;
    onConfirm: (reason?: string) => void;
  } | null>(null);
  const [petConflict, setPetConflict] = useState<{
    conflict: PetBookedConflict;
    wantedStarts: string;
    wantedLocationId: string;
    wantedServiceId: string;
  } | null>(null);
  const [extras, setExtras] = useState<AppointmentExtra[]>([]);
  const [extrasSaved, setExtrasSaved] = useState<AppointmentExtra[]>([]);
  const [extrasBaseline, setExtrasBaseline] = useState("[]");
  const [extraQuery, setExtraQuery] = useState("");
  const [extraPrice, setExtraPrice] = useState("");
  const [editForm, setEditForm] = useState({
    pet_id: "",
    service_id: "",
    staff_id: "",
    location_id: "",
    starts_at: "",
    notes: "",
    status: "pendiente",
  });
  const [editBaseline, setEditBaseline] = useState({
    pet_id: "",
    service_id: "",
    staff_id: "",
    location_id: "",
    starts_at: "",
    notes: "",
    status: "pendiente",
  });
  const [nowTick, setNowTick] = useState(() => Date.now());

  const lockedStaffId = perms.isColaborador ? myStaff.data?.id ?? null : null;
  useEffect(() => {
    if (!lockedStaffId) return;
    setStaffId(lockedStaffId);
    setFormStaffId(lockedStaffId);
  }, [lockedStaffId]);

  const extrasFingerprint = (rows: AppointmentExtra[]) =>
    JSON.stringify(
      [...rows]
        .map((ex) => ({
          id: ex.id,
          q: Number(ex.quantity),
          p: Number(ex.unit_price),
          n: ex.item_name,
        }))
        .sort((a, b) => a.id.localeCompare(b.id)),
    );

  const extrasDirty = extrasFingerprint(extras) !== extrasBaseline;
  const formDirty =
    editForm.pet_id !== editBaseline.pet_id ||
    editForm.service_id !== editBaseline.service_id ||
    editForm.staff_id !== editBaseline.staff_id ||
    editForm.location_id !== editBaseline.location_id ||
    editForm.starts_at !== editBaseline.starts_at ||
    editForm.status !== editBaseline.status ||
    editForm.notes !== editBaseline.notes;
  const canSaveNotify = formDirty || extrasDirty;

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const refreshList = (...keys: string[][]) => {
    void Promise.all(keys.map((queryKey) => qc.invalidateQueries({ queryKey })));
  };

  const loadExtras = async (
    appointmentId: string,
    opts?: { syncBaseline?: boolean; keepLocal?: boolean },
  ) => {
    try {
      const rows = await listAppointmentExtras(appointmentId);
      setExtras((prev) => {
        if (!opts?.keepLocal) return rows;
        const drafts = prev.filter((e) => isDraftExtraId(e.id));
        const qtyById = new Map(prev.map((e) => [e.id, e]));
        const merged = rows.map((r) => {
          const local = qtyById.get(r.id);
          if (local && Number(local.quantity) !== Number(r.quantity)) {
            const qty = Number(local.quantity);
            return { ...r, quantity: qty, total: qty * Number(r.unit_price) };
          }
          return r;
        });
        return [...merged, ...drafts];
      });
      setExtrasSaved(rows);
      if (opts?.syncBaseline !== false) {
        setExtrasBaseline(extrasFingerprint(rows));
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudieron cargar extras");
      if (!opts?.keepLocal) {
        setExtras([]);
        setExtrasSaved([]);
      }
      if (opts?.syncBaseline) setExtrasBaseline("[]");
    }
  };

  const openManage = (a: Appointment) => {
    setOpenForm(false);
    setSelected(a);
    setCitaPromo(null);
    const form = {
      pet_id: a.pet_id ?? "",
      service_id: a.service_id ?? "",
      staff_id: a.staff_id ?? "",
      location_id: appointmentLocation(a, activeLocations)?.id || a.location_id || "",
      starts_at: toLocalInputValue(new Date(a.starts_at)),
      notes: a.notes ?? "",
      status: normalizeStatus(a.status),
    };
    setEditForm(form);
    setEditBaseline(form);
    setExtraQuery("");
    setExtraPrice("");
    if (perms.canSeeWhatsAppLinks) {
      const fallback = chatLinksFromAppointment(a);
      setLastWa(fallback.items);
      setWaMissing(fallback.missing);
      setWaPetName(a.pets?.name ?? null);
      setWaLoading(true);
    }
    if (perms.isStaff) {
      void loadExtras(a.id, { syncBaseline: true });
    } else {
      setExtras([]);
      setExtrasBaseline("");
    }
    refreshList(["pets"], ["staff"], ["services"], ["appointments"]);
  };

  useEffect(() => {
    if (!selected?.id || !perms.canSeeWhatsAppLinks) return;
    let cancelled = false;
    setWaLoading(true);
    void fetchAppointmentWhatsAppLinks(selected.id)
      .then((data) => {
        if (cancelled) return;
        setLastWa(data.items ?? []);
        setWaMissing(
          (data.missing ?? [])
            .map((m) => (m.full_name || "").trim())
            .filter(Boolean),
        );
        setWaPetName(data.pet_name || selected.pets?.name || null);
      })
      .catch(() => {
        if (cancelled) return;
        const fallback = chatLinksFromAppointment(selected);
        setLastWa(fallback.items);
        setWaMissing(fallback.missing);
      })
      .finally(() => {
        if (!cancelled) setWaLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selected?.id, perms.canSeeWhatsAppLinks, selected]);

  const openNewAppointment = (day?: Date) => {
    const target = day ?? new Date();
    setSelected(null);
    setStartsAt(defaultStartsAtForDay(target));
    if (locFilter && locFilter !== "todas") setFormLocationId(locFilter);
    setOpenForm(true);
    // Siempre traer listados frescos al abrir el alta
    refreshList(["pets"], ["staff"], ["services"]);
  };

  useEffect(() => {
    if (search.google === "connected") {
      qc.invalidateQueries({ queryKey: ["google-status"] });
    }
  }, [search.google, qc]);

  useEffect(() => {
    const pid = search.pet;
    if (!pid) return;
    setPetId(pid);
    setOpenForm(true);
    void navigate({
      to: "/panel/agenda",
      search: agendaSearchPreserveModulo({
        google: search.google,
        service: search.service,
        pet: undefined,
        modulo: search.modulo,
      }),
      replace: true,
    });
  }, [search.pet, search.google, search.service, search.modulo, navigate]);

  useEffect(() => {
    const sid = search.service;
    if (!sid) return;
    // Deep-link de baño del home: no abrir el formulario spa encima del chip Veterinaria.
    if (search.modulo === "veterinary") return;
    let cancelled = false;
    setServiceId(sid);
    setOpenForm(true);
    void (async () => {
      try {
        const slot = await fetchNextAppointmentSlot({
          service_id: sid,
          location_id: formLocationId || undefined,
        });
        if (cancelled) return;
        setStartsAt(toLocalInputValue(new Date(slot.starts_at)));
        toast.message(`Primer turno libre: ${slot.label}`, {
          description: new Date(slot.starts_at).toLocaleString("es-CO", {
            weekday: "short",
            day: "2-digit",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
          }),
        });
      } catch (e) {
        if (cancelled) return;
        setStartsAt(defaultStartsAtForDay(new Date()));
        toast.error(e instanceof Error ? e.message : "No se encontró un turno libre");
      } finally {
        if (!cancelled) {
          // Usar fullPath /panel/agenda (nunca el id /_authenticated/...), o la URL queda rota.
          void navigate({
            to: "/panel/agenda",
            search: agendaSearchPreserveModulo({
              google: search.google,
              service: undefined,
              pet: search.pet,
              modulo: search.modulo,
            }),
            replace: true,
          });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [search.service, search.google, search.pet, search.modulo, navigate, formLocationId]);

  useEffect(() => {
    if (search.modulo === "veterinary") setOpenForm(false);
  }, [search.modulo]);

  const persistLocalExtras = async (appointmentId: string) => {
    const savedIds = new Set(extrasSaved.map((e) => e.id));
    for (const ex of extras) {
      if (isDraftExtraId(ex.id)) {
        await addAppointmentExtra(appointmentId, {
          item_name: ex.item_name,
          quantity: Number(ex.quantity),
          unit_price: Number(ex.unit_price),
        });
        continue;
      }
      if (!savedIds.has(ex.id)) continue;
      const orig = extrasSaved.find((row) => row.id === ex.id);
      if (orig && Number(orig.quantity) !== Number(ex.quantity)) {
        await updateAppointmentExtra(appointmentId, ex.id, { quantity: Number(ex.quantity) });
      }
    }
    const keepIds = new Set(extras.filter((e) => !isDraftExtraId(e.id)).map((e) => e.id));
    for (const orig of extrasSaved) {
      if (!keepIds.has(orig.id) && orig.line_kind !== "shoot") {
        await deleteAppointmentExtra(appointmentId, orig.id);
      }
    }
  };

  const addLocalExtra = (input: {
    item_name: string;
    unit_price: number;
    quantity?: number;
    category?: string;
  }) => {
    if (!selected) return;
    const quantity = input.quantity ?? 1;
    const material_role = visitCareRoleFromItem({
      name: input.item_name,
      category: input.category,
    });
    setExtras((prev) => [
      ...prev,
      {
        id: newDraftExtraId(),
        appointment_id: selected.id,
        pet_id: selected.pet_id ?? null,
        owner_id: null,
        item_name: input.item_name,
        quantity,
        unit_price: input.unit_price,
        total: quantity * input.unit_price,
        line_kind: "vitrina",
        material_role,
      },
    ]);
    setExtraQuery("");
    setExtraPrice("");
    toast.message("Producto en la cita · el inventario se reserva al Guardar cambios");
  };

  const bumpLocalExtraQty = (extraId: string, quantity: number) => {
    setExtras((prev) =>
      prev.map((ex) =>
        ex.id === extraId
          ? { ...ex, quantity, total: quantity * Number(ex.unit_price) }
          : ex,
      ),
    );
  };

  const saveMut = useMutation({
    mutationFn: async (
      opts?: { price?: number; cancel_reason?: string } & Partial<VisitStartPayload>,
    ) => {
      if (!selected) throw new Error("Sin cita");
      if (!formDirty && !extrasDirty && opts?.price == null && !opts?.cancel_reason) {
        throw new Error("No hay cambios para guardar");
      }
      const nextStatus = editForm.status;
      if (nextStatus === "finalizada" && normalizeStatus(selected.status) !== "finalizada") {
        setFinishAppt(selected);
        setSelected(null);
        return null;
      }
      if (extrasDirty) {
        await persistLocalExtras(selected.id);
        const rows = await listAppointmentExtras(selected.id);
        setExtras(rows);
        setExtrasSaved(rows);
        setExtrasBaseline(extrasFingerprint(rows));
      }
      // PATCH ya notifica por correo (actualización o cancelación) con snapshot + notas.
      if (formDirty || opts?.price != null || opts?.cancel_reason) {
        const patched = await updateAppointment(selected.id, {
          pet_id: editForm.pet_id || undefined,
          service_id: editForm.service_id || undefined,
          ...(perms.isCliente
            ? {
                starts_at: new Date(editForm.starts_at).toISOString(),
                notes: editForm.notes,
              }
            : {
                staff_id: editForm.staff_id || null,
                location_id: editForm.location_id || null,
                starts_at: new Date(editForm.starts_at).toISOString(),
              }),
          ...(perms.canChangeAppointmentStatus ? { status: nextStatus } : {}),
          ...(opts?.price != null ? { price: opts.price } : {}),
          ...(opts?.medicated_declared != null
            ? { medicated_declared: opts.medicated_declared }
            : {}),
          ...(opts?.colorimetry_declared != null
            ? { colorimetry_declared: opts.colorimetry_declared }
            : {}),
          ...(opts?.visit_care_lines?.length
            ? { visit_care_lines: opts.visit_care_lines }
            : {}),
          ...(opts?.cancel_reason ? { cancel_reason: opts.cancel_reason } : {}),
        });
        return {
          ok: true,
          template_key:
            nextStatus === "cancelada" ? "appointment_cancelled" : "appointment_updated",
          email_notifications: patched.email_notifications ?? [],
          reschedule_pending: Boolean(
            (patched as { reschedule_pending?: boolean }).reschedule_pending,
          ),
          eligible_staff: (patched as { eligible_staff?: { id: string; full_name: string }[] })
            .eligible_staff,
        };
      }
      // Solo extras: avisá con el snapshot actual
      return notifyAppointmentUpdate(selected.id);
    },
    onSuccess: (row) => {
      if (!row) return;
      if ("reschedule_pending" in row && row.reschedule_pending) {
        toast.message("Usaste los 3 reagendamientos. El 4.º quedó pendiente de aprobación del spa.");
      } else {
        const mailed = (row.email_notifications ?? []).filter((n) => n.sent).length;
        toast.success(
          mailed > 0
            ? `Cambios guardados · aviso enviado a ${mailed} humano${mailed > 1 ? "s" : ""}`
            : "Cambios guardados (correo en log si SMTP no está configurado)",
        );
      }
      setExtrasBaseline(extrasFingerprint(extrasSaved));
      setEditBaseline(editForm);
      setSelected(null);
      void qc.invalidateQueries({ queryKey: ["appointments"] });
      void qc.invalidateQueries({ queryKey: ["inventory"] });
      void qc.invalidateQueries({ queryKey: ["notifications"] });
      void qc.invalidateQueries({ queryKey: ["appointment-reschedules"] });
    },
    onError: (e) => {
      const booked = petAlreadyBooked(e);
      if (booked) {
        toast.error(booked.message);
        return;
      }
      if (e instanceof ApiError && e.status === 409 && e.detail && typeof e.detail === "object") {
        const d = e.detail as { message?: string; suggestions?: { full_name: string }[] };
        const names = (d.suggestions ?? []).map((s) => s.full_name).join(", ");
        toast.error(
          `${d.message ?? e.message}${names ? ` · Sugeridos: ${names}` : ""}`,
        );
        return;
      }
      toast.error(e instanceof Error ? e.message : "No se pudo guardar");
    },
  });

  const statusMut = useMutation({
    mutationFn: ({
      id,
      status,
      price,
      medicated_declared,
      colorimetry_declared,
      visit_care_lines,
      cancel_reason,
    }: {
      id: string;
      status: string;
      price?: number;
      cancel_reason?: string;
    } & Partial<VisitStartPayload>) =>
      updateAppointmentStatus(id, status, {
        ...(price != null ? { price } : {}),
        ...(medicated_declared != null ? { medicated_declared } : {}),
        ...(colorimetry_declared != null ? { colorimetry_declared } : {}),
        ...(visit_care_lines?.length ? { visit_care_lines } : {}),
        ...(cancel_reason ? { cancel_reason } : {}),
      }),
    onSuccess: () => {
      setPricePrompt(null);
      void qc.invalidateQueries({ queryKey: ["appointments"] });
      void qc.invalidateQueries({ queryKey: ["inventory"] });
      toast.success("Estado actualizado");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Error"),
  });

  const addExtraMut = useMutation({
    mutationFn: async (input: {
      item_name: string;
      unit_price: number;
      quantity?: number;
      category?: string;
    }) => {
      addLocalExtra(input);
    },
  });

  const deleteExtraMut = useMutation({
    mutationFn: async (extraId: string) => {
      setExtras((prev) => prev.filter((ex) => ex.id !== extraId));
    },
    onSuccess: () => {
      toast.message("Se quita al Guardar cambios · el inventario no se toca hasta entonces");
    },
  });

  const patchExtraMut = useMutation({
    mutationFn: async ({ extraId, quantity }: { extraId: string; quantity: number }) => {
      bumpLocalExtraQty(extraId, quantity);
    },
  });

  const cancelMut = useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason?: string }) => {
      if (perms.isCliente) {
        await updateAppointment(id, { status: "cancelada" });
      } else {
        await updateAppointmentStatus(id, "cancelada", {
          ...(reason ? { cancel_reason: reason } : {}),
        });
      }
    },
    onSuccess: () => {
      toast.success("Turno cancelado. Avisamos por correo a los dueños.");
      setSelected(null);
      void qc.invalidateQueries({ queryKey: ["appointments"] });
      void qc.invalidateQueries({ queryKey: ["inventory"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo cancelar"),
  });

  const readyMut = useMutation({
    mutationFn: (id: string) => markAppointmentReady(id),
    onSuccess: () => {
      toast.success("Mascota marcada lista para recoger");
      void qc.invalidateQueries({ queryKey: ["appointments"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo marcar listo"),
  });

  const create = useMutation({
    mutationFn: () =>
      createAppointment({
        pet_id: petId,
        service_id: serviceId,
        staff_id: perms.isCliente ? null : lockedStaffId || formStaffId || null,
        location_id: formLocationId || null,
        starts_at: new Date(startsAt).toISOString(),
        notes: notes || undefined,
        sync_google: perms.canConnectGoogle,
        material_selections: Object.keys(shootSelections).length ? shootSelections : undefined,
      }),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["appointments"] });
      setOpenForm(false);
      setNotes("");
      setShootSelections({});
      setPetId("");
      setServiceId("");
      setFormStaffId("");
      const links =
        perms.canSeeWhatsAppLinks && data.whatsapp_links?.length
          ? data.whatsapp_links
          : perms.canSeeWhatsAppLinks && data.whatsapp_link
            ? [{ link: data.whatsapp_link }]
            : [];
      setLastWa(links);
      setWaMissing(
        (data.whatsapp_missing ?? [])
          .map((m) => (m.full_name || "").trim())
          .filter(Boolean),
      );
      setWaPetName(data.pets?.name ?? null);
      // Asegurar que la semana visible incluye la cita nueva
      const createdDay = new Date(startsAt);
      setAnchor(startOfWeek(createdDay));

      const emailed = (data.email_notifications ?? []).filter((n) => n.sent).length;
      const emailTargets = (data.owner_emails ?? []).length;
      const emailFails = (data.email_notifications ?? []).filter((n) => !n.sent);
      if (emailed > 0) {
        toast.success(
          `Cita creada. Correo de confirmación a ${emailed} dueño${emailed > 1 ? "s" : ""}.`,
        );
      } else if (emailTargets > 0) {
        const reason = (emailFails[0] as { reason?: string } | undefined)?.reason;
        toast.warning(
          reason === "sin_email"
            ? "Cita creada, pero el humano no tiene correo en la ficha."
            : reason === "smtp_ausente" || reason === "mail_log_only"
              ? "Cita creada. El correo no se envió: SMTP no configurado (Configuración → Correo)."
              : "Cita creada. El correo no se envió (revisá SMTP en Configuración → Correo).",
        );
      } else if (emailFails.some((n) => (n as { reason?: string }).reason === "sin_email")) {
        toast.warning("Cita creada. No hay correo en el humano de compañía para notificar.");
      } else if (data.google?.synced) {
        toast.success("Cita creada y enviada a Google Calendar");
      } else if (data.google?.error) {
        toast.warning(`Cita guardada en Spa Kira. Google: ${data.google.error}`);
      } else {
        toast.success("Cita creada en Spa Kira");
      }
      if (data.google?.synced && (data.google.attendees?.length ?? 0) > 1) {
        toast.message(`Invitación Google a ${data.google.attendees!.length} dueños`);
      }
    },
    onError: (e) => {
      const booked = petAlreadyBooked(e);
      if (booked) {
        setPetConflict({
          conflict: booked,
          wantedStarts: new Date(startsAt).toISOString(),
          wantedLocationId: formLocationId,
          wantedServiceId: serviceId,
        });
        return;
      }
      if (e instanceof ApiError && e.status === 409 && e.detail && typeof e.detail === "object") {
        const d = e.detail as { message?: string; suggestions?: { full_name: string }[] };
        const names = (d.suggestions ?? []).map((s) => s.full_name).join(", ");
        toast.error(`${d.message ?? e.message}${names ? ` · Sugeridos: ${names}` : ""}`);
        return;
      }
      toast.error(e instanceof Error ? e.message : "No se pudo crear");
    },
  });

  const reviewMut = useMutation({
    mutationFn: (input: {
      id: string;
      status: "approved" | "rejected";
      lock_further?: boolean;
    }) => reviewAppointmentReschedule(input.id, input),
    onSuccess: (row) => {
      toast.success(row.status === "approved" ? "Reagendamiento aprobado" : "Pedido rechazado");
      void qc.invalidateQueries({ queryKey: ["appointment-reschedules"] });
      void qc.invalidateQueries({ queryKey: ["appointments"] });
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo revisar"),
  });

  const breeds = useMemo(
    () =>
      [...new Set((appts.data ?? []).map((a) => a.pets?.breed).filter(Boolean) as string[])].sort(),
    [appts.data],
  );

  const days = Array.from({ length: 7 }).map((_, i) => {
    const d = new Date(anchor);
    d.setDate(d.getDate() + i);
    return d;
  });

  const filtered = (appts.data ?? []).filter((a) => {
    if (!isVisibleOnAgenda(a.status)) return false;
    const text = `${a.pets?.name ?? ""} ${a.pets?.owners?.full_name ?? ""}`.toLowerCase();
    if (q && !text.includes(q.toLowerCase())) return false;
    if (breed !== "todas" && a.pets?.breed !== breed) return false;
    const effectiveStaff = lockedStaffId || staffId;
    if (effectiveStaff !== "todos" && a.staff_id !== effectiveStaff) return false;
    if (status !== "todos" && a.status !== status) return false;
    if (locFilter && locFilter !== "todas") {
      const lid = appointmentLocation(a, activeLocations)?.id || a.location_id || "";
      if (lid !== locFilter) return false;
    }
    return true;
  });

  const rangeLabel = `${days[0]!.toLocaleDateString("es-CO", { day: "numeric", month: "short" })} — ${days[6]!.toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric" })}`;
  const filterLocation =
    locFilter === "todas"
      ? null
      : activeLocations.find((x) => x.id === locFilter) ?? null;

  const hoursQ = useQuery({
    queryKey: ["business-hours", formLocationId || "primary"],
    queryFn: () => getBusinessHours(formLocationId || undefined),
    enabled: openForm,
    staleTime: 60_000,
  });
  const when = startsAt ? new Date(startsAt) : new Date();
  const selectedDate = Number.isNaN(when.getTime()) ? new Date() : when;
  const formWeekStart = ymd(startOfWeek(selectedDate));
  const weekSlotsQ = useQuery({
    ...weekSlotsQuery(formWeekStart, formLocationId || undefined),
    enabled: openForm,
    staleTime: 15_000,
  });
  const selectedDaySlots = weekSlotsQ.data?.days?.find((d) => d.date === ymd(selectedDate));
  const slotByHour = new Map((selectedDaySlots?.slots ?? []).map((s) => [s.hour, s]));
  const selectedHour = selectedDate.getHours();
  const pyWeekday = (selectedDate.getDay() + 6) % 7;
  const hoursDay = hoursQ.data?.days?.find((d) => d.weekday === pyWeekday);
  const hourChoices = hourOptionsFromDay(hoursDay);
  const hoursShown = hourChoices.includes(selectedHour)
    ? hourChoices
    : [...hourChoices, selectedHour].sort((a, b) => a - b);
  const startsAtDayKey = dayKey(selectedDate);
  const isStartsToday = startsAtDayKey === dayKey(new Date());
  const isStartsTomorrow = startsAtDayKey === dayKey(addDays(new Date(), 1));

  return (
    <AppShell
      title={perms.isStaff && !perms.isColaborador ? "Agenda" : "Mi agenda"}
      subtitle={
        perms.isCliente
          ? `${rangeLabel} · pedí, cambiá o cancelá tus turnos`
          : perms.isColaborador && myStaff.data
            ? `${rangeLabel} · ${myStaff.data.full_name}`
            : `${rangeLabel} · ${
                locFilter === "todas" || !filterLocation
                  ? "todas las sedes"
                  : filterLocation.name
              } · tocá una ficha para gestionar`
      }
      actions={
        <Button
          className="h-10 rounded-xl"
          onClick={() =>
            agendaCreateKind(search.modulo) === "veterinary"
              ? setVetCreate((current) => current + 1)
              : openNewAppointment()
          }
        >
          <Plus className="mr-2 h-4 w-4" />
          {showingVet ? "Nueva cita veterinaria" : "Nueva cita"}
        </Button>
      }
    >
      {activeLocations.length && !showingVet && !showingAll ? (
        <WorkingLocationBar
          noun="Agenda"
          location={filterLocation ?? activeLocations[0] ?? null}
          locations={activeLocations}
          selectedId={locFilter}
          allOption={
            activeLocations.length > 1
              ? { id: "todas", label: "Todas las sedes" }
              : undefined
          }
          onChange={(id) => {
            setLocFilter(id);
            if (id !== "todas") {
              writeWorkingLocationId(id);
              setFormLocationId(id);
            }
          }}
        />
      ) : null}
      {perms.isAdmin && !showingVet && (pendingReschedules.data?.length ?? 0) > 0 ? (
        <div className="card-soft mb-6 p-5">
          <h3 className="font-display text-lg font-bold text-primary">
            4.º reagendamiento (revisión)
          </h3>
          <ul className="mt-3 space-y-3">
            {(pendingReschedules.data ?? []).map((r) => (
              <li
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-secondary/50 p-3 text-sm"
              >
                <div>
                  <p className="font-medium">{r.pet_name ?? "Mascota"} · {r.requested_email}</p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(r.previous_starts_at).toLocaleString("es-CO")} →{" "}
                    {new Date(r.requested_starts_at).toLocaleString("es-CO")}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    className="rounded-xl"
                    disabled={reviewMut.isPending}
                    onClick={() => reviewMut.mutate({ id: r.id, status: "approved" })}
                  >
                    Aprobar
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="rounded-xl"
                    disabled={reviewMut.isPending}
                    onClick={() => reviewMut.mutate({ id: r.id, status: "rejected" })}
                  >
                    Rechazar
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="rounded-xl text-destructive"
                    disabled={reviewMut.isPending}
                    onClick={() =>
                      reviewMut.mutate({ id: r.id, status: "rejected", lock_further: true })
                    }
                  >
                    No más cambios
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="card-soft p-4 sm:p-5">
        {canSeeVeterinaryAgenda ? (
          <div className="mb-3 flex flex-wrap gap-2">
            {(
              [
                ["spa", "Spa"],
                ["veterinary", "Veterinaria"],
                ["todos", "Todos"],
              ] as const
            ).map(([id, label]) => {
              const active = showingAll ? "todos" : showingVet ? "veterinary" : "spa";
              return (
              <button
                key={id}
                type="button"
                className={`rounded-full border px-3 py-1 text-xs ${
                  active === id
                    ? "border-accent bg-accent/15"
                    : "border-border text-muted-foreground"
                }`}
                onClick={() =>
                  void navigate({
                    to: "/panel/agenda",
                    search: {
                      google: search.google,
                      // Deep-link de baño no debe quedar pegado al chip Veterinaria.
                      service: id === "veterinary" ? undefined : search.service,
                      pet: search.pet,
                      modulo: id === "spa" ? undefined : id,
                    },
                  })
                }
              >
                {label}
              </button>
              );
            })}
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-xl border border-border bg-card p-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9 rounded-lg"
              onClick={() => {
                const d = new Date(anchor);
                d.setDate(d.getDate() - 7);
                setAnchor(d);
              }}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              className="h-9 rounded-lg px-3 text-sm"
              onClick={() => setAnchor(startOfWeek(new Date()))}
            >
              Hoy
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9 rounded-lg"
              onClick={() => {
                const d = new Date(anchor);
                d.setDate(d.getDate() + 7);
                setAnchor(d);
              }}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          <div className="flex min-w-[200px] flex-1 items-center gap-2">
            <Filter className="h-4 w-4 shrink-0 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar mascota o propietario…"
              className="h-10 rounded-xl"
            />
          </div>

          {!showingVet && !showingAll ? (
          <>
          <Select
            value={breed}
            onValueChange={setBreed}
            onOpenChange={(open) => {
              if (open) refreshList(["appointments"]);
            }}
          >
            <SelectTrigger className="h-10 w-[160px] rounded-xl">
              <SelectValue placeholder="Raza" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todas">Todas las razas</SelectItem>
              {breeds.map((b) => (
                <SelectItem key={b} value={b}>
                  {b}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {lockedStaffId ? (
            <div className="flex h-10 items-center rounded-xl border border-border px-3 text-sm text-muted-foreground">
              {myStaff.data?.full_name ?? "Mis turnos"}
            </div>
          ) : perms.isStaff ? (
            <Select
              value={staffId}
              onValueChange={setStaffId}
              onOpenChange={(open) => {
                if (open) refreshList(["staff"], ["appointments"]);
              }}
            >
              <SelectTrigger className="h-10 w-[170px] rounded-xl">
                <SelectValue placeholder="Encargado" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todo el personal</SelectItem>
                {staffForForm
                  .filter((s) => !isAdminStaffJob(s.role_title))
                  .map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.full_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}

          <Select
            value={status}
            onValueChange={setStatus}
            onOpenChange={(open) => {
              if (open) refreshList(["appointments"]);
            }}
          >
            <SelectTrigger className="h-10 w-[150px] rounded-xl">
              <SelectValue placeholder="Estado" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos los estados</SelectItem>
              {AGENDA_FILTER_STATUSES.map((s) => (
                <SelectItem key={s} value={s} className="capitalize">
                  {statusMeta(s).label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          </>
          ) : null}
        </div>
      </div>

      {showingVet ? (
        <VeterinaryWeek anchor={anchor} query={q} createRequest={vetCreate} />
      ) : (
      <div className="relative mt-6 overflow-x-auto pb-1">
        <div className="grid min-w-[84rem] grid-cols-7 gap-3">
        {days.map((d) => {
          const key = dayKey(d);
          const list = filtered.filter((a) => dayKey(new Date(a.starts_at)) === key);
          const needle = q.trim().toLowerCase();
          const vetItems = showingAll
            ? (vetWeek.data?.items ?? []).filter((item) => {
                if (item.status === "cancelada") return false;
                if (dayKey(new Date(item.starts_at)) !== key) return false;
                if (!needle) return true;
                return `${item.pet_name} ${item.owner_name ?? ""}`.toLowerCase().includes(needle);
              })
            : [];
          const examItems = showingAll
            ? (vetWeek.data?.exams ?? []).filter((item) => {
                if (dayKey(new Date(item.starts_at)) !== key) return false;
                if (!needle) return true;
                return `${item.pet_name} ${item.owner_name ?? ""} ${item.exam_name}`.toLowerCase().includes(needle);
              })
            : [];
          const isToday = key === dayKey(new Date());
          return (
            <div
              key={key}
              className={[
                "flex min-h-[220px] flex-col rounded-2xl border p-3",
                isToday ? "border-accent/40 bg-blush/30" : "border-border bg-card",
              ].join(" ")}
            >
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-1">
                <div className="min-w-0">
                  <p className="truncate text-xs uppercase tracking-wider text-muted-foreground">
                    {d.toLocaleDateString("es-CO", { weekday: "short" })}
                  </p>
                  <p className="font-display text-lg font-bold text-primary">{d.getDate()}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
                    {list.length + vetItems.length + examItems.length}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-7 w-7 rounded-lg"
                    title={`Nueva cita el ${d.toLocaleDateString("es-CO")}`}
                    onClick={() => openNewAppointment(d)}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              <div className="mt-3 space-y-2">
                {list.map((a) => {
                  const meta = appointmentStatusMeta(a.status, a.paid_at);
                  const st = normalizeStatus(a.status);
                  const loc = appointmentLocation(a, activeLocations);
                  const locTone = loc?.id ? locationChrome(loc.id) : null;
                  const prog =
                    perms.canSeeServiceProgress && st === "enproceso"
                      ? appointmentProgress(a.starts_at, a.duration_min, new Date(nowTick))
                      : null;
                  return (
                    <article
                      key={a.id}
                      className="overflow-hidden rounded-2xl border border-border/70 bg-background p-3 shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-lift"
                      style={
                        locTone
                          ? { borderLeftColor: locTone.accent, borderLeftWidth: 3 }
                          : undefined
                      }
                    >
                      {showingAll ? (
                        <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-blush-foreground">
                          Spa
                        </p>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => openManage(a)}
                        className="w-full text-left"
                      >
                        <div className="flex items-start gap-2.5">
                          {a.pets?.photo_url ? (
                            <img
                              src={resolveMediaUrl(a.pets.photo_url)}
                              alt={a.pets.name}
                              className="h-12 w-12 shrink-0 rounded-xl object-cover"
                            />
                          ) : (
                            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary/10 text-sm font-semibold text-primary">
                              {initials(a.pets?.name ?? "?")}
                            </span>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold leading-snug text-foreground [overflow-wrap:anywhere]">
                              {a.pets?.name}
                            </p>
                            {loc ? (
                              <p
                                className="mt-0.5 text-[11px] font-semibold leading-snug [overflow-wrap:anywhere]"
                                style={{ color: locTone?.accent }}
                                title={loc.name}
                              >
                                {loc.name}
                              </p>
                            ) : null}
                            <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
                              {time(a.starts_at)}
                            </p>
                            {a.services?.name ? (
                              <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground [overflow-wrap:anywhere]">
                                {a.services.name}
                              </p>
                            ) : null}
                            <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground [overflow-wrap:anywhere]">
                              Atiende · {a.staff?.full_name || "sin asignar"}
                            </p>
                            <p className="mt-1.5 text-sm font-semibold text-accent">
                              {appointmentShowsChargedPrice(a, perms.isCliente)
                                ? cop(appointmentChargeTotal(a))
                                : PENDING_SERVICE_PRICE_LABEL}
                              {Number(a.extras_count ?? 0) > 0 ? (
                                <span className="ml-1 text-[11px] font-normal text-muted-foreground">
                                  · {a.extras_count} extra
                                  {Number(a.extras_count) === 1 ? "" : "s"}
                                </span>
                              ) : null}
                            </p>
                            {a.ready_at && st !== "finalizada" ? (
                              <p className="mt-1 text-[10px] font-medium text-mint-foreground">
                                Listo para recoger
                              </p>
                            ) : null}
                          </div>
                        </div>
                        {prog ? (
                          <div className="mt-2">
                            <div className="mb-1 flex justify-between text-[10px] text-muted-foreground">
                              <span>
                                {prog.overtime
                                  ? `+${prog.elapsedMin - (a.duration_min || 60)} min`
                                  : `${prog.remainingMin} min rest.`}
                              </span>
                              <span>{Math.round(prog.ratio * 100)}%</span>
                            </div>
                            <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
                              <div
                                className={cn(
                                  "h-full rounded-full transition-all duration-500",
                                  prog.overtime ? "bg-destructive" : "bg-accent",
                                )}
                                style={{ width: `${Math.round(prog.ratio * 100)}%` }}
                              />
                            </div>
                          </div>
                        ) : null}
                      </button>
                      {perms.canChangeAppointmentStatus && st !== "finalizada" ? (
                      <div
                        className="mt-2.5"
                        onClick={(e) => e.stopPropagation()}
                        onPointerDown={(e) => e.stopPropagation()}
                      >
                        <Select
                          value={normalizeStatus(a.status)}
                          disabled={
                            editableAppointmentStatuses(user?.role, a.status).length === 1
                          }
                          onValueChange={(v) => {
                            if (v === "finalizada") {
                              setFinishAppt(a);
                              return;
                            }
                            if (v === "enproceso" && normalizeStatus(a.status) !== "enproceso") {
                              setPricePrompt({ appointment: a, mode: "status", nextStatus: v });
                              return;
                            }
                            if (v === "cancelada" && normalizeStatus(a.status) === "enproceso") {
                              setConfirmAction({
                                title: "Cancelar servicio en proceso",
                                description:
                                  "Esto es una reversión: se avisa a los dueños y el inventario vuelve con traza. Solo admin. Anotá por qué.",
                                actionLabel: "Sí, cancelar y devolver stock",
                                reasonRequired: true,
                                onConfirm: (reason) =>
                                  statusMut.mutate({
                                    id: a.id,
                                    status: v,
                                    cancel_reason: reason,
                                  }),
                              });
                              return;
                            }
                            statusMut.mutate({ id: a.id, status: v });
                          }}
                        >
                          <SelectTrigger className={cn("h-9 rounded-xl text-xs", meta.className)}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {editableAppointmentStatuses(user?.role, a.status).map((s) => (
                              <SelectItem key={s} value={s} className="text-xs" title={statusMeta(s).hint}>
                                {statusMeta(s).label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      ) : st === "finalizada" && !a.paid_at && perms.canFinishAppointments ? (
                        <div className="mt-2.5">
                          <Select
                            value="por_cobrar"
                            onValueChange={(v) => {
                              if (v !== "cobrar") return;
                              paidAtRef.current = null;
                              payFromCardRef.current = true;
                              setPayAppt(a);
                            }}
                          >
                            <SelectTrigger
                              className={cn("h-auto min-h-9 rounded-xl text-left text-xs", meta.className)}
                              aria-label={`Estado de cobro de ${a.pets?.name ?? "la cita"}`}
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="por_cobrar" className="text-xs">
                                Por cobrar
                              </SelectItem>
                              <SelectItem value="cobrar" className="text-xs">
                                Registrar cobro
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      ) : (
                        <div className="mt-2.5">
                          <StatusPill label={meta.label} className={meta.className} hint={meta.hint} />
                        </div>
                      )}
                    </article>
                  );
                })}
                {vetItems.map((item) => (
                  <article
                    key={item.id}
                    className="overflow-hidden rounded-2xl border border-sky/40 bg-background p-3 shadow-soft"
                    style={{ borderLeftWidth: 3 }}
                  >
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-sky-foreground">
                      Veterinaria
                    </p>
                    <p className="mt-1 text-sm font-semibold text-foreground">{item.pet_name}</p>
                    <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">{time(item.starts_at)}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{item.service_name}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">Atiende · {item.vet_name}</p>
                  </article>
                ))}
                {examItems.map((item) => (
                  <article
                    key={item.id}
                    className="overflow-hidden rounded-2xl border border-sky/40 bg-background p-3 shadow-soft"
                    style={{ borderLeftWidth: 3 }}
                  >
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-sky-foreground">Examen</p>
                    <p className="mt-1 text-sm font-semibold text-foreground">{item.pet_name}</p>
                    <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">{time(item.starts_at)}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{item.exam_name}</p>
                  </article>
                ))}
                {!list.length && !vetItems.length && !examItems.length ? (
                  <button
                    type="button"
                    onClick={() => openNewAppointment(d)}
                    className="w-full rounded-xl border border-dashed border-border py-6 text-center text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:bg-secondary/40 hover:text-foreground"
                  >
                    Sin citas · tocar para agendar
                  </button>
                ) : null}
              </div>
            </div>
          );
        })}
        </div>
      </div>
      )}

      {openForm && !showingVet ? (
        <div ref={altaRef} id="agenda-alta" className="card-soft mt-6 scroll-mt-32 p-5">
          <h3 className="font-display text-lg font-bold text-primary">Nueva cita</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {perms.isCliente
              ? "Elegí mascota, servicio y horario. El spa asigna quién te atiende."
              : "Se guarda en Spa Kira, se envía correo a cada dueño con email y, si Google está conectado, se invita a todos los dueños."}
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Mascota</Label>
              <Select
                value={petId}
                onValueChange={(v) => {
                  if (v === NEW_PET) {
                    void navigate({
                      to: "/panel/mascotas",
                      search: { alta: true, from: "agenda" },
                    });
                    return;
                  }
                  setPetId(v);
                }}
                onOpenChange={(open) => {
                  if (open) refreshList(["pets"]);
                }}
              >
                <SelectTrigger className="h-11 rounded-xl">
                  <SelectValue placeholder="Elegir mascota" />
                </SelectTrigger>
                <SelectContent>
                  {(pets.data ?? [])
                    .filter((p) => !!p?.id)
                    .map((p) => {
                      const owners = petOwnerLabel(p);
                      return (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name}
                          {owners ? ` · ${owners}` : ""}
                        </SelectItem>
                      );
                    })}
                  <SelectItem value={NEW_PET}>+ Crear mascota y dueño</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Servicio</Label>
              <Select
                value={serviceId}
                onValueChange={setServiceId}
                onOpenChange={(open) => {
                  if (open) refreshList(["services"]);
                }}
              >
                <SelectTrigger className="h-11 rounded-xl">
                  <SelectValue placeholder="Elegir servicio" />
                </SelectTrigger>
                <SelectContent>
                  {(services.data ?? []).map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {perms.isCliente
                        ? `${s.name} · ${s.duration_min} min`
                        : `${s.name} · ${copRange(s.price_min, s.price_max, s.price)}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {activeLocations.length ? (
              <div className="space-y-2">
                <Label>Sede</Label>
                <Select
                  value={formLocationId || activeLocations[0]?.id}
                  onValueChange={setFormLocationId}
                >
                  <SelectTrigger className="h-11 rounded-xl">
                    <SelectValue placeholder="Elegir sede" />
                  </SelectTrigger>
                  <SelectContent>
                    {activeLocations.map((loc) => (
                      <SelectItem key={loc.id} value={loc.id}>
                        {loc.name}
                        {loc.city && loc.city !== loc.name ? ` · ${loc.city}` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
            {!perms.isCliente ? (
            <div className="space-y-2">
              <Label>Encargado</Label>
              <Select
                value={formStaffId || "none"}
                onValueChange={(v) => setFormStaffId(v === "none" ? "" : v)}
                onOpenChange={(open) => {
                  if (open) refreshList(["staff"]);
                }}
              >
                <SelectTrigger className="h-11 rounded-xl">
                  <SelectValue placeholder="Opcional" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sin asignar</SelectItem>
                  {staffForForm
                    .filter((s) => s.active !== false)
                    .filter((s) => {
                      if (perms.isCliente) return true;
                      const svc = (services.data ?? []).find((x) => x.id === serviceId);
                      return staffCoversService(s, svc?.activities);
                    })
                    .map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.full_name}
                        {s.skills?.length ? ` · ${s.skills.join(", ")}` : ""}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
              {serviceId ? (
                <p className="text-[11px] text-muted-foreground">
                  Solo se listan colaboradores que cubren las actividades del servicio. El admin
                  puede forzar otro desde Gestión si hace falta.
                </p>
              ) : null}
            </div>
            ) : (
              <p className="sm:col-span-2 text-xs text-muted-foreground">
                El encargado lo asigna el spa según horarios y disponibilidad. No se elige ni se
                modifica desde acá.
              </p>
            )}
            <div className="space-y-2 sm:col-span-2">
              <Label>Fecha y hora</Label>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={isStartsToday ? "default" : "outline"}
                  className="h-8 rounded-lg"
                  onClick={() => setStartsAt(defaultStartsAtForDay(new Date()))}
                >
                  Hoy
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={isStartsTomorrow ? "default" : "outline"}
                  className="h-8 rounded-lg"
                  onClick={() => setStartsAt(defaultStartsAtForDay(addDays(new Date(), 1)))}
                >
                  Mañana
                </Button>
              </div>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 w-full justify-start rounded-xl font-medium"
                  >
                    <CalendarDays className="mr-2 h-4 w-4 shrink-0 text-primary" />
                    <span className="truncate first-letter:uppercase">
                      {selectedDate.toLocaleDateString("es-CO", {
                        weekday: "long",
                        day: "numeric",
                        month: "long",
                      })}
                    </span>
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    locale={es}
                    selected={selectedDate}
                    onSelect={(d) => {
                      if (!d) return;
                      const next = new Date(d);
                      next.setHours(selectedHour, 0, 0, 0);
                      setStartsAt(toLocalInputValue(next));
                    }}
                  />
                </PopoverContent>
              </Popover>
              <TooltipProvider delayDuration={200}>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Clock className="mr-1 h-3.5 w-3.5 text-muted-foreground" />
                  {hoursShown.map((h) => {
                    const slot = slotByHour.get(h);
                    const remainingHint = hourRemainingLabel(slot);
                    return (
                      <Tooltip key={h}>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            title={remainingHint}
                            onClick={() => {
                              const next = new Date(selectedDate);
                              next.setHours(h, 0, 0, 0);
                              setStartsAt(toLocalInputValue(next));
                            }}
                            className={cn(
                              "h-9 min-w-[4.25rem] rounded-full border px-3 text-sm font-medium transition",
                              selectedHour === h
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border bg-card text-foreground hover:border-primary/40",
                            )}
                          >
                            {String(h).padStart(2, "0")}:00
                          </button>
                        </TooltipTrigger>
                        <TooltipContent side="top">{remainingHint}</TooltipContent>
                      </Tooltip>
                    );
                  })}
                </div>
              </TooltipProvider>
              {hoursDay && !hoursDay.is_open ? (
                <p className="text-[11px] text-muted-foreground">
                  Ese día la sede figura cerrada; igual podés dejar la cita.
                </p>
              ) : null}
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>Notas</Label>
              <Input
                className="h-11 rounded-xl"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Indicaciones para el groomer…"
              />
            </div>
            {petId && serviceId ? (
              <div className="sm:col-span-2">
                <MaterialEstimatePanel
                  serviceId={serviceId}
                  petId={petId}
                  compact
                  draftSelections={shootSelections}
                  onDraftSelectionsChange={setShootSelections}
                />
              </div>
            ) : null}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              className="h-11 rounded-xl"
              disabled={!petId || !serviceId || !startsAt || create.isPending}
              onClick={() => create.mutate()}
            >
              {create.isPending ? "Guardando…" : "Crear cita"}
            </Button>
            <Button variant="outline" className="h-11 rounded-xl" onClick={() => setOpenForm(false)}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : null}

      {perms.canSeeWhatsAppLinks && (lastWa?.length || waMissing.length) ? (
        <div className="mb-6">
          <AppointmentWhatsAppBar
            items={lastWa ?? []}
            missingNames={waMissing}
            petName={waPetName}
          />
        </div>
      ) : null}

      {!filtered.length ? (
        <div className="mt-6">
          <Empty message="Ningún resultado con los filtros seleccionados." />
        </div>
      ) : null}

      <FinishAppointmentDialog
        appointment={finishAppt}
        open={!!finishAppt}
        initialCouponCode={finishCouponCode}
        onOpenChange={(o) => {
          if (!o) {
            setFinishAppt(null);
            setFinishCouponCode(null);
          }
        }}
        onDone={() => {
          setFinishAppt(null);
          setFinishCouponCode(null);
          setCitaPromo(null);
          void qc.invalidateQueries({ queryKey: ["appointments"] });
          void qc.invalidateQueries({ queryKey: ["pets"] });
          void qc.invalidateQueries({ queryKey: ["sales"] });
        }}
      />

      <RegisterPaymentDialog
        appointmentId={payAppt?.id ?? null}
        canShareWhatsApp={perms.canSeeWhatsAppLinks}
        onRegistered={(paidAt) => {
          paidAtRef.current = paidAt;
          for (const key of ["appointments", "finance", "sales", "sale"]) {
            void qc.invalidateQueries({ queryKey: [key] });
          }
        }}
        onClose={() => {
          if (!payAppt) return;
          if (payFromCardRef.current) {
            setPayAppt(null);
            return;
          }
          returnFocusRef.current = true;
          openManage({ ...payAppt, paid_at: paidAtRef.current ?? payAppt.paid_at ?? null });
          setPayAppt(null);
        }}
      />

      <ConfirmServicePriceDialog
        open={!!pricePrompt}
        petName={pricePrompt?.appointment.pets?.name}
        defaultPrice={pricePrompt?.appointment.price}
        saving={statusMut.isPending || saveMut.isPending}
        onOpenChange={(o) => {
          if (!o) setPricePrompt(null);
        }}
        onConfirm={(payload) => {
          if (!pricePrompt) return;
          if (pricePrompt.mode === "status") {
            statusMut.mutate({
              id: pricePrompt.appointment.id,
              status: pricePrompt.nextStatus,
              ...payload,
            });
            setPricePrompt(null);
            return;
          }
          saveMut.mutate(payload);
          setPricePrompt(null);
        }}
      />

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent
          className="flex max-h-[92vh] w-[calc(100vw-1.5rem)] max-w-3xl flex-col overflow-hidden rounded-3xl p-0"
          onOpenAutoFocus={(e) => {
            if (!returnFocusRef.current) return;
            returnFocusRef.current = false;
            const target = payButtonRef.current ?? invoiceButtonRef.current;
            if (!target) return;
            e.preventDefault();
            target.focus();
          }}
        >
          {selected ? (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="shrink-0 bg-gradient-to-br from-primary/12 via-blush/40 to-background px-6 pb-4 pt-6 pr-12">
                <div className="flex items-start gap-4">
                  {selected.pets?.photo_url ? (
                    <img
                      src={resolveMediaUrl(selected.pets.photo_url)}
                      alt={selected.pets.name}
                      className="h-16 w-16 shrink-0 rounded-2xl object-cover ring-2 ring-white/70"
                    />
                  ) : (
                    <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-primary/10 text-lg font-semibold text-primary">
                      {initials(selected.pets?.name ?? "?")}
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary/80">
                      Gestionar cita
                    </p>
                    <h2 className="font-display text-xl font-bold text-primary">
                      {selected.pets?.name ?? "Cita"}
                    </h2>
                    {appointmentLocation(selected, activeLocations) ? (
                      <p className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-primary">
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        {appointmentLocation(selected, activeLocations)?.name}
                      </p>
                    ) : null}
                    <p className="mt-2 text-sm leading-snug text-muted-foreground">
                      <span className="font-medium text-foreground">Tu colaborador es:</span>
                      <br />
                      {selected.staff?.full_name ?? "Sin asignar"}
                    </p>
                    <p className="mt-1.5 text-sm leading-snug text-muted-foreground">
                      <span className="font-medium text-foreground">Humano de compañía:</span>
                      <br />
                      {selected.pets?.owners?.full_name ?? "—"}
                    </p>
                    {perms.canSeeWhatsAppLinks && lastWa?.length ? (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {lastWa.map((wa) => (
                          <Button key={wa.link} asChild className="h-9 rounded-xl">
                            <a href={wa.link} target="_blank" rel="noopener noreferrer">
                              <MessageCircle className="mr-1.5 h-4 w-4" />
                              WhatsApp{wa.full_name ? ` · ${wa.full_name}` : ""}
                            </a>
                          </Button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2 sm:col-span-2">
                    <Label>Mascota</Label>
                    <Select
                      value={editForm.pet_id}
                      onValueChange={(v) => setEditForm((f) => ({ ...f, pet_id: v }))}
                    >
                      <SelectTrigger className="h-11 rounded-xl">
                        <SelectValue placeholder="Mascota" />
                      </SelectTrigger>
                      <SelectContent>
                        {(pets.data ?? [])
                          .filter((p) => !!p?.id)
                          .map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                              {p.name}
                              {petOwnerLabel(p) ? ` · ${petOwnerLabel(p)}` : ""}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Servicio</Label>
                    <Select
                      value={editForm.service_id}
                      onValueChange={(v) => setEditForm((f) => ({ ...f, service_id: v }))}
                    >
                      <SelectTrigger className="h-11 rounded-xl">
                        <SelectValue placeholder="Servicio" />
                      </SelectTrigger>
                      <SelectContent>
                        {(services.data ?? []).map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {perms.isCliente
                              ? `${s.name} · ${s.duration_min} min`
                              : `${s.name} · ${copRange(s.price_min, s.price_max, s.price)}`}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  {activeLocations.length ? (
                  <div className="space-y-2">
                    <Label>Sede</Label>
                    <Select
                      value={editForm.location_id || activeLocations[0]?.id}
                      onValueChange={(v) => setEditForm((f) => ({ ...f, location_id: v }))}
                      disabled={perms.isCliente}
                    >
                      <SelectTrigger className="h-11 rounded-xl">
                        <SelectValue placeholder="Sede" />
                      </SelectTrigger>
                      <SelectContent>
                        {activeLocations.map((loc) => (
                          <SelectItem key={loc.id} value={loc.id}>
                            {loc.name}
                            {loc.city && loc.city !== loc.name ? ` · ${loc.city}` : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  ) : null}
                  {!perms.isCliente ? (
                  <div className="space-y-2">
                    <Label>Colaborador asignado</Label>
                    <Select
                      value={editForm.staff_id || "none"}
                      onValueChange={(v) =>
                        setEditForm((f) => ({ ...f, staff_id: v === "none" ? "" : v }))
                      }
                    >
                      <SelectTrigger className="h-11 rounded-xl">
                        <SelectValue placeholder="Asignar" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Sin asignar</SelectItem>
                        {staffForForm
                          .filter((s) => s.active)
                          .filter((s) => !isAdminStaffJob(s.role_title))
                          .map((s) => {
                            const svc = (services.data ?? []).find(
                              (x) => x.id === editForm.service_id,
                            );
                            const ok = staffCoversService(s, svc?.activities);
                            return (
                              <SelectItem key={s.id} value={s.id}>
                                {s.full_name}
                                {!ok ? " · (no cubre actividades)" : ""}
                              </SelectItem>
                            );
                          })}
                      </SelectContent>
                    </Select>
                    <p className="text-[11px] text-muted-foreground">
                      Si el colaborador no cubre el servicio, al guardar el sistema rechaza y
                      sugiere quién sí puede. Podés tomar o intercambiar turnos si no hay solape.
                    </p>
                  </div>
                  ) : (
                    <div className="space-y-2">
                      <Label>Encargado</Label>
                      <p className="rounded-xl border border-border bg-secondary/40 px-3 py-2.5 text-sm">
                        {selected.staff?.full_name ?? "El spa lo asigna"}
                      </p>
                    </div>
                  )}
                  <div className="space-y-2">
                    <Label>Fecha y hora</Label>
                    <Input
                      type="datetime-local"
                      className="h-11 rounded-xl"
                      value={editForm.starts_at}
                      disabled={perms.isCliente && Boolean(selected.reschedule_locked)}
                      onChange={(e) => setEditForm((f) => ({ ...f, starts_at: e.target.value }))}
                    />
                    {perms.isCliente ? (
                      <p className="text-[11px] text-muted-foreground">
                        Podés cambiar fecha y hora con Guardar (máx. 3). El 4.º lo revisa el spa.
                        Usados: {selected.reschedule_count ?? 0}/3
                        {selected.reschedule_locked ? " · el spa bloqueó más cambios" : ""}
                      </p>
                    ) : null}
                  </div>
                  <div className="space-y-2">
                    <Label>Estado</Label>
                    {perms.canChangeAppointmentStatus ? (
                    <Select
                      value={editForm.status}
                      disabled={
                        editableAppointmentStatuses(user?.role, selected.status).length === 1
                      }
                      onValueChange={(v) => setEditForm((f) => ({ ...f, status: v }))}
                    >
                      <SelectTrigger className="h-11 rounded-xl">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {editableAppointmentStatuses(user?.role, selected.status).map((s) => (
                            <SelectItem key={s} value={s}>
                              {appointmentStatusMeta(s, selected.paid_at).label}
                            </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    ) : (
                      <p
                        className="cursor-help rounded-xl border border-border bg-secondary/40 px-3 py-2.5 text-sm"
                        title={appointmentStatusMeta(selected.status, selected.paid_at).hint}
                      >
                        {appointmentStatusMeta(selected.status, selected.paid_at).label}
                      </p>
                    )}
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label>Notas</Label>
                    <Input
                      className="h-11 rounded-xl"
                      value={editForm.notes}
                      disabled={!perms.isCliente}
                      readOnly={!perms.isCliente}
                      onChange={(e) => setEditForm((f) => ({ ...f, notes: e.target.value }))}
                      title={
                        perms.isCliente
                          ? "Indicaciones para el spa"
                          : "Solo el humano de compañía puede editar notas, y solo antes de En proceso"
                      }
                    />
                    <p className="text-[11px] text-muted-foreground">
                      {perms.isCliente
                        ? "Estas notas las ve el spa al preparar el servicio."
                        : "Solo el humano de compañía puede editar las notas, y únicamente antes de En proceso. Admin y colaborador no pueden modificarlas."}
                    </p>
                  </div>
                </div>

                {selected.service_id && selected.pet_id ? (
                  <div className="mt-4">
                    <MaterialEstimatePanel
                      appointmentId={selected.id}
                      serviceId={selected.service_id}
                      petId={selected.pet_id}
                      showInternalCosts={!perms.isCliente}
                      onBillableChange={() =>
                        void loadExtras(selected.id, { keepLocal: true, syncBaseline: false })
                      }
                    />
                  </div>
                ) : null}

                {!perms.isCliente ? (
                  <div className="mt-4">
                    <CouponApplyFields
                      browseOnly
                      subtotal={
                        Number(selected.price || 0) +
                        extras.filter((ex) => ex.price_status !== "pending").reduce((s, ex) => s + Number(ex.total || 0), 0)
                      }
                      customerId={selected.pets?.owners?.id ?? selected.pets?.owner_id}
                      petId={selected.pet_id}
                      serviceIds={selected.service_id ? [selected.service_id] : []}
                      value={citaPromo}
                      onChange={setCitaPromo}
                    />
                  </div>
                ) : null}

                {perms.canSeeServiceProgress &&
                normalizeStatus(selected.status) === "enproceso" ? (
                  <div className="mt-4 rounded-2xl border border-border bg-secondary/30 p-3">
                    {(() => {
                      const prog = appointmentProgress(
                        selected.starts_at,
                        selected.duration_min,
                        new Date(nowTick),
                      );
                      return (
                        <>
                          <div className="mb-1.5 flex justify-between text-xs text-muted-foreground">
                            <span>
                              Servicio · {selected.duration_min} min
                              {prog.overtime ? " · tiempo extra" : ""}
                            </span>
                            <span>{Math.round(prog.ratio * 100)}%</span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-secondary">
                            <div
                              className={cn(
                                "h-full rounded-full",
                                prog.overtime ? "bg-destructive" : "bg-accent",
                              )}
                              style={{ width: `${Math.round(prog.ratio * 100)}%` }}
                            />
                          </div>
                        </>
                      );
                    })()}
                  </div>
                ) : null}

                {perms.isStaff || perms.isCliente ? (
                <>
                {(() => {
                  const extrasStatus = normalizeStatus(selected.status);
                  const canEditExtras =
                    (perms.isCliente && extrasStatus === "pendiente") ||
                    (perms.isStaff &&
                      extrasStatus !== "finalizada" &&
                      extrasStatus !== "cancelada");
                  const chargeExtras = extras.filter((ex) => ex.line_kind === "addon");
                  const supplyExtras = extras.filter((ex) => ex.line_kind !== "addon");
                  return (
                <>
                <div className="mt-4 rounded-2xl border border-border p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Cargos
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Domicilio y otros cobros. No descuentan inventario.
                  </p>
                  <CommercialAddonRequest
                    appointmentId={selected.id}
                    canRequest={canEditExtras}
                    onChanged={() => void loadExtras(selected.id, { keepLocal: true })}
                  />
                  {chargeExtras.length ? (
                    <ul className="mt-3 space-y-2">
                      {chargeExtras.map((ex) => (
                        <li key={ex.id} className="rounded-xl bg-secondary/40 px-3 py-2.5 text-sm">
                          <div className="flex items-start justify-between gap-2">
                            <p className="min-w-0 flex-1 font-medium text-foreground">{ex.item_name}</p>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 shrink-0 text-destructive"
                              aria-label={`Quitar ${ex.item_name}`}
                              disabled={!canEditExtras || deleteExtraMut.isPending}
                              onClick={() => {
                                setConfirmAction({
                                  title: "Quitar cargo",
                                  description: `¿Quitar “${ex.item_name}” de esta cita?`,
                                  actionLabel: "Quitar",
                                  onConfirm: () => deleteExtraMut.mutate(ex.id),
                                });
                              }}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                          {ex.price_status === "pending" ? (
                            <p className="mt-1 text-xs text-amber-700">
                              Precio por confirmar
                              {ex.request_address ? ` · ${ex.request_address}` : ""}
                            </p>
                          ) : (
                            <p className="mt-1 text-sm font-semibold text-accent">{cop(Number(ex.total) || 0)}</p>
                          )}
                          {ex.price_status === "pending" && perms.isAdmin ? (
                            <form
                              className="mt-2 flex gap-2"
                              onSubmit={(e) => {
                                e.preventDefault();
                                const price = Number(new FormData(e.currentTarget).get("price"));
                                if (!Number.isFinite(price) || price < 0) {
                                  toast.error("Indicá un precio");
                                  return;
                                }
                                void confirmCommercialAddonPrice(selected.id, ex.id, price)
                                  .then(() => {
                                    toast.success("Precio confirmado");
                                    void loadExtras(selected.id, { keepLocal: true });
                                  })
                                  .catch((err: unknown) =>
                                    toast.error(err instanceof Error ? err.message : "No se pudo confirmar"),
                                  );
                              }}
                            >
                              <Input name="price" type="number" min={0} className="h-8 w-28" placeholder="Precio" />
                              <Button type="submit" size="sm">
                                Confirmar
                              </Button>
                            </form>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
                <div className="mt-4 rounded-2xl border border-border p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Insumos y productos
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Cualquier producto de esta sede (medicado, tinte, vitrina u otro). Si no está,
                    escribí el nombre y un precio. Hasta Guardar cambios no se reserva inventario.
                  </p>
                  {(services.data ?? []).some(
                    (svc) =>
                      svc.id === selected.service_id &&
                      (svc.activities ?? []).includes("pulgas"),
                  ) ? (
                    <p className="mt-2 text-xs text-muted-foreground">
                      Este baño ya incluye el antipulgas. Se descuenta en los insumos del
                      servicio, según el peso, y no se suma como adicional.
                    </p>
                  ) : (
                    <AntipulgasBox
                      appointmentId={selected.id}
                      canEdit={canEditExtras && perms.isStaff}
                      revision={extras.map((row) => row.id).join(",")}
                      onChanged={() => void loadExtras(selected.id, { keepLocal: true })}
                      onInventoryItem={hideAntipulgasItem}
                    />
                  )}
                  {canEditExtras ? (
                    <div className="relative mt-3">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      className="h-12 rounded-2xl border-border/80 bg-card pl-10 shadow-soft"
                      placeholder="Buscar producto o escribir uno nuevo…"
                      value={extraQuery}
                      onChange={(e) => setExtraQuery(e.target.value)}
                    />
                  </div>
                  ) : (
                    <p className="mt-2 text-xs text-muted-foreground">
                      {perms.isCliente
                        ? "Los extras se editan solo con el turno Agendado."
                        : "Esta cita ya no admite extras."}
                    </p>
                  )}
                  {canEditExtras && extraQuery.trim().length >= 1 ? (
                    <ul className="mt-2 overflow-hidden rounded-2xl border border-border bg-card shadow-lift">
                      {extraSearchHits(productCatalog, extraQuery).map((item) => (
                          <li key={item.id}>
                            <button
                              type="button"
                              disabled={perms.isCliente && item.available < 1}
                              className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm transition-colors hover:bg-secondary/60 disabled:opacity-50"
                              onClick={() =>
                                addExtraMut.mutate({
                                  item_name: item.name,
                                  unit_price: item.unit_price,
                                  category: item.category,
                                })
                              }
                            >
                              <span className="min-w-0">
                                <span className="block truncate font-medium">{item.name}</span>
                                <span className="text-[11px] text-muted-foreground">{item.category}</span>
                              </span>
                              <span className="shrink-0 text-xs font-medium text-accent">
                                {cop(item.unit_price)}
                                {item.available ? ` · quedan ${item.available}` : " · sin stock"}
                              </span>
                            </button>
                          </li>
                        ))}
                      {perms.isStaff &&
                      extraSearchAllowsCustom(extraQuery, productCatalog) &&
                      !queryMatchesAntipulgas(extraQuery, antipulgasItemName) ? (
                        <li className="border-t border-border p-2">
                          <div className="flex gap-2">
                            <Input
                              className="h-9 rounded-lg"
                              placeholder="Precio"
                              value={extraPrice}
                              onChange={(e) => setExtraPrice(e.target.value)}
                            />
                            <Button
                              type="button"
                              size="sm"
                              className="rounded-lg"
                              disabled={addExtraMut.isPending}
                              onClick={() => {
                                const price = Number(extraPrice);
                                if (!Number.isFinite(price) || price < 0) {
                                  toast.error("Indicá un precio válido");
                                  return;
                                }
                                addExtraMut.mutate({
                                  item_name: extraQuery.trim(),
                                  unit_price: price,
                                });
                              }}
                            >
                              Agregar
                            </Button>
                          </div>
                        </li>
                      ) : null}
                    </ul>
                  ) : null}

                  <ul className="mt-3 space-y-2">
                    {supplyExtras.map((ex) => {
                      const visitCare =
                        ex.material_role === "medicated" || ex.material_role === "dye";
                      const qty = visitCare
                        ? Number(ex.quantity) || 0
                        : Math.max(1, Number(ex.quantity) || 1);
                      const unit = Number(ex.unit_price) || 0;
                      const total = Number(ex.total) || qty * unit;
                      const treatment = ex.line_kind === "treatment";
                      return (
                        <li
                          key={ex.id}
                          className="rounded-xl bg-secondary/40 px-3 py-2.5 text-sm"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="min-w-0 flex-1 font-medium leading-snug text-foreground">
                              {ex.item_name}
                              {ex.line_kind === "shoot" ? (
                                <span className="ml-2 text-[10px] uppercase tracking-wide text-accent">
                                  adicional
                                </span>
                              ) : null}
                            </p>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 shrink-0 text-destructive"
                              aria-label={`Eliminar ${ex.item_name}`}
                              disabled={
                                !canEditExtras ||
                                deleteExtraMut.isPending ||
                                ex.line_kind === "shoot"
                              }
                              onClick={() => {
                                setConfirmAction({
                                  title: "Quitar extra",
                                  description: `¿Quitar “${ex.item_name}” de esta cita?`,
                                  actionLabel: "Quitar",
                                  onConfirm: () => deleteExtraMut.mutate(ex.id),
                                });
                              }}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                            {treatment ? (
                              <p className="text-xs text-muted-foreground">Cantidad fija</p>
                            ) : (
                            <div className="flex items-center gap-1.5">
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                className="h-8 w-8 rounded-lg"
                                disabled={
                                  !canEditExtras ||
                                  patchExtraMut.isPending ||
                                  qty <= (visitCare ? 0.1 : 1)
                                }
                                aria-label="Restar"
                                onClick={() =>
                                  patchExtraMut.mutate({
                                    extraId: ex.id,
                                    quantity: visitCare ? Math.max(0.1, qty - 1) : qty - 1,
                                  })
                                }
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </Button>
                              <Input
                                type="number"
                                min={visitCare ? 0.1 : 1}
                                step={visitCare ? 0.1 : 1}
                                className="h-8 w-16 rounded-lg px-1 text-center text-sm"
                                value={qty}
                                onChange={(e) => {
                                  const raw = Number(e.target.value);
                                  const next = visitCare
                                    ? Number.isFinite(raw) && raw > 0
                                      ? raw
                                      : qty
                                    : Math.max(1, Math.floor(raw || 1));
                                  setExtras((prev) =>
                                    prev.map((row) =>
                                      row.id === ex.id
                                        ? {
                                            ...row,
                                            quantity: next,
                                            total: next * unit,
                                          }
                                        : row,
                                    ),
                                  );
                                }}
                                onBlur={(e) => {
                                  const raw = Number(e.target.value);
                                  const next = visitCare
                                    ? Number.isFinite(raw) && raw > 0
                                      ? raw
                                      : Number(ex.quantity) || 0
                                    : Math.max(1, Math.floor(raw || 1));
                                  if (next !== Number(ex.quantity)) {
                                    patchExtraMut.mutate({ extraId: ex.id, quantity: next });
                                  }
                                }}
                              />
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                className="h-8 w-8 rounded-lg"
                                disabled={!canEditExtras || patchExtraMut.isPending}
                                aria-label="Sumar"
                                onClick={() =>
                                  patchExtraMut.mutate({ extraId: ex.id, quantity: qty + 1 })
                                }
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                            )}
                            <div className="text-right text-xs leading-snug">
                              <p className="text-muted-foreground">
                                Unitario {cop(unit)}
                              </p>
                              <p className="font-semibold text-accent">Total {cop(total)}</p>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                    {!supplyExtras.length ? (
                      <li className="rounded-2xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                        Sin productos en insumos. Buscá arriba para agregar.
                      </li>
                    ) : null}
                  </ul>
                </div>
                <div className="mt-4 space-y-1 rounded-2xl border border-border p-4 text-sm">
                    <div className="flex justify-between text-muted-foreground">
                      <span>Servicio</span>
                      <span>
                        {appointmentShowsChargedPrice(selected, perms.isCliente)
                          ? cop(selected.price)
                          : PENDING_SERVICE_PRICE_LABEL}
                      </span>
                    </div>
                    {chargeExtras.map((ex) => (
                      <div key={ex.id} className="flex justify-between text-muted-foreground">
                        <span>{ex.item_name}</span>
                        <span>
                          {ex.price_status === "pending" ? "Por confirmar" : cop(Number(ex.total) || 0)}
                        </span>
                      </div>
                    ))}
                    <div className="flex justify-between text-muted-foreground">
                      <span>Insumos cobrados</span>
                      <span>
                        {cop(
                          supplyExtras
                            .filter((ex) => ex.price_status !== "pending")
                            .reduce((s, ex) => s + Number(ex.total || 0), 0),
                        )}
                      </span>
                    </div>
                    {citaPromo?.valid && Number(citaPromo.discount_amount || 0) > 0 ? (
                      <div className="flex justify-between text-muted-foreground">
                        <span>
                          Descuento
                          {citaPromo.code || citaPromo.name
                            ? ` (${citaPromo.code || citaPromo.name})`
                            : ""}
                        </span>
                        <span className="text-primary">
                          −{cop(Number(citaPromo.discount_amount || 0))}
                        </span>
                      </div>
                    ) : null}
                    <div className="flex justify-between font-semibold text-accent">
                      <span>Total</span>
                      <span>
                        {appointmentShowsChargedPrice(selected, perms.isCliente)
                          ? cop(
                              Math.max(
                                0,
                                Number(selected.price || 0) +
                                  extras.filter((ex) => ex.price_status !== "pending").reduce((s, ex) => s + Number(ex.total || 0), 0) -
                                  (citaPromo?.valid ? Number(citaPromo.discount_amount || 0) : 0),
                              ),
                            )
                          : PENDING_SERVICE_PRICE_LABEL}
                      </span>
                    </div>
                    {appointmentShowsChargedPrice(selected, perms.isCliente) ? (
                      normalizeStatus(selected.status) === "finalizada" ? null : (
                        <p className="pt-1 text-[11px] leading-snug text-muted-foreground">
                          Medicado, tinte y vitrina quedan en insumos. El stock se reserva al
                          Guardar cambios.
                        </p>
                      )
                    ) : (
                      <p className="pt-1 text-[11px] leading-snug text-muted-foreground">
                        {PENDING_SERVICE_PRICE_NOTE}
                      </p>
                    )}
                    {!citaPromo?.valid ? (
                      <p className="pt-1 text-[11px] text-muted-foreground">
                        Automáticas y fidelización se suman al cobrar y cerrar.
                      </p>
                    ) : null}
                  </div>
                </>
                  );
                })()}
                </>
                ) : null}

              </div>

              <div className="shrink-0 border-t border-border px-6 py-4">
                {normalizeStatus(selected.status) === "finalizada" ? (
                  <p className="mb-3 text-[11px] text-muted-foreground">
                    Servicio cerrado
                    {selected.paid_at
                      ? ": cobro validado. No se puede devolver, cancelar ni borrar."
                      : ": pendiente de cobro. No se puede devolver, cancelar ni borrar."}
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  {perms.isStaff || perms.isCliente ? (
                    <>
                      {normalizeStatus(selected.status) === "finalizada" ? (
                        <>
                          {perms.canFinishAppointments && !selected.paid_at ? (
                            <Button
                              ref={payButtonRef}
                              type="button"
                              className="rounded-xl"
                              onClick={() => {
                                paidAtRef.current = null;
                                payFromCardRef.current = false;
                                setPayAppt(selected);
                                setSelected(null);
                              }}
                            >
                              Registrar cobro
                            </Button>
                          ) : null}
                          <Button
                            ref={invoiceButtonRef}
                            type="button"
                            variant="outline"
                            className="rounded-xl"
                            onClick={() => {
                              void openAppointmentInvoice(selected.id, "view").catch((e) =>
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
                              void openAppointmentInvoice(selected.id, "download").catch((e) =>
                                toast.error(
                                  e instanceof Error ? e.message : "No se pudo descargar el PDF",
                                ),
                              );
                            }}
                          >
                            Descargar PDF
                          </Button>
                        </>
                      ) : null}
                      <Button
                        className="rounded-xl"
                        disabled={
                          saveMut.isPending ||
                          !canSaveNotify ||
                          normalizeStatus(selected.status) === "finalizada" ||
                          normalizeStatus(selected.status) === "cancelada"
                        }
                        onClick={() => {
                          if (
                            editForm.status === "enproceso" &&
                            normalizeStatus(selected.status) !== "enproceso"
                          ) {
                            setPricePrompt({
                              appointment: selected,
                              mode: "save",
                              nextStatus: "enproceso",
                            });
                            return;
                          }
                          if (
                            editForm.status === "cancelada" &&
                            normalizeStatus(selected.status) === "enproceso"
                          ) {
                            setConfirmAction({
                              title: "Cancelar servicio en proceso",
                              description:
                                "Esto es una reversión: se avisa a los dueños y el inventario vuelve con traza. Anotá por qué.",
                              actionLabel: "Sí, cancelar y devolver stock",
                              reasonRequired: true,
                              onConfirm: (reason) => saveMut.mutate({ cancel_reason: reason }),
                            });
                            return;
                          }
                          saveMut.mutate(undefined);
                        }}
                      >
                        <Pencil className="mr-2 h-4 w-4" />
                        {saveMut.isPending ? "Guardando…" : "Guardar cambios"}
                      </Button>
                      {perms.canFinishAppointments &&
                      normalizeStatus(selected.status) === "enproceso" &&
                      !selected.ready_at ? (
                        <Button
                          variant="outline"
                          className="rounded-xl"
                          disabled={readyMut.isPending}
                          onClick={() => readyMut.mutate(selected.id)}
                        >
                          Marcar listo
                        </Button>
                      ) : null}
                      {selected.ready_at && normalizeStatus(selected.status) !== "finalizada" ? (
                        <span className="inline-flex items-center rounded-full bg-mint/25 px-3 py-2 text-xs font-medium text-mint-foreground">
                          Listo para recoger
                        </span>
                      ) : null}
                      {perms.canFinishAppointments &&
                      normalizeStatus(selected.status) === "enproceso" ? (
                      <Button
                        variant="outline"
                        className="rounded-xl"
                        onClick={() => {
                          setFinishCouponCode(citaPromo?.code || null);
                          setFinishAppt(selected);
                          setSelected(null);
                        }}
                      >
                        Cobrar y cerrar
                      </Button>
                      ) : null}
                      {canCancelAppointment(user?.role, selected.status) ? (
                      <Button
                        variant="outline"
                        className="rounded-xl border-destructive/30 text-destructive hover:bg-destructive hover:text-destructive-foreground"
                        disabled={cancelMut.isPending}
                        onClick={() => {
                          const petName = selected.pets?.name ?? (perms.isCliente ? "tu mascota" : "esta mascota");
                          const fromEnproceso = normalizeStatus(selected.status) === "enproceso";
                          setConfirmAction({
                            title: fromEnproceso ? "Cancelar servicio en proceso" : "Cancelar turno",
                            description: fromEnproceso
                              ? `¿Cancelar el servicio de ${petName} ya en proceso? Es una reversión de admin: se avisa por correo y el inventario vuelve con traza.`
                              : `¿Cancelar el turno de ${petName}? Avisaremos por correo.`,
                            actionLabel: fromEnproceso
                              ? "Sí, cancelar y devolver stock"
                              : "Sí, cancelar",
                            reasonRequired: fromEnproceso,
                            onConfirm: (reason) =>
                              cancelMut.mutate({ id: selected.id, reason }),
                          });
                        }}
                      >
                        <Trash2 className="mr-2 h-4 w-4" /> Cancelar turno
                      </Button>
                      ) : null}
                    </>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!petConflict}
        onOpenChange={(o) => {
          if (!o) setPetConflict(null);
        }}
      >
        <DialogContent className="max-w-md rounded-3xl p-6">
          <h2 className="font-display text-xl font-bold text-primary">Ya hay una cita</h2>
          {petConflict ? (
            <div className="mt-3 space-y-3 text-sm">
              <p className="text-muted-foreground">{petConflict.conflict.message}</p>
              <div className="rounded-2xl bg-secondary/60 p-3 text-sm">
                <p className="font-medium">
                  {petConflict.conflict.appointment.pet_name || "Mascota"} ·{" "}
                  {petConflict.conflict.appointment.service_name || "Servicio"}
                </p>
                <p className="mt-1 text-muted-foreground first-letter:uppercase">
                  {whenAgendaLabel(petConflict.conflict.appointment.starts_at)}
                  {petConflict.conflict.appointment.location_name
                    ? ` · ${petConflict.conflict.appointment.location_name}`
                    : ""}
                </p>
              </div>
              <p className="text-xs text-muted-foreground">
                Nueva hora pedida:{" "}
                <span className="font-medium text-foreground first-letter:uppercase">
                  {whenAgendaLabel(petConflict.wantedStarts)}
                </span>
              </p>
              <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                <Button
                  className="rounded-xl"
                  onClick={() => {
                    const payload = petConflict;
                    setPetConflict(null);
                    void updateAppointment(payload.conflict.appointment.id, {
                      starts_at: payload.wantedStarts,
                      location_id: payload.wantedLocationId || undefined,
                      service_id: payload.wantedServiceId || undefined,
                    })
                      .then(() => {
                        toast.success("Actualizamos la cita que ya estaba agendada.");
                        setOpenForm(false);
                        void qc.invalidateQueries({ queryKey: ["appointments"] });
                      })
                      .catch((err: Error) => toast.error(err.message || "No se pudo actualizar"));
                  }}
                >
                  Sí, actualizarla
                </Button>
                <Button variant="outline" className="rounded-xl" onClick={() => setPetConflict(null)}>
                  Dejarla como está
                </Button>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!confirmAction}
        title={confirmAction?.title}
        description={confirmAction?.description}
        confirmLabel={confirmAction?.actionLabel ?? "Confirmar"}
        cancelLabel="Volver"
        pending={cancelMut.isPending || statusMut.isPending || saveMut.isPending}
        reasonRequired={confirmAction?.reasonRequired}
        onConfirm={(reason) => confirmAction?.onConfirm(reason)}
        onOpenChange={(o) => {
          if (!o) setConfirmAction(null);
        }}
      />
    </AppShell>
  );
}
