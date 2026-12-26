import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { api, ApiError, getApiBase, getToken } from "@/lib/api";
import type { IdentityStyles } from "@/lib/identity-styles";
import type { HomeHero } from "@/lib/home-hero";
import type { MarkPaidInput, MarkPaidResult, PaymentPreview } from "@/lib/register-payment";

export type Owner = {
  id: string;
  full_name: string;
  document_type?: string | null;
  document_id: string | null;
  legal_name?: string | null;
  dv?: string | null;
  tax_regime?: string | null;
  fiscal_responsibilities?: string | null;
  city?: string | null;
  department?: string | null;
  invoice_email?: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  address: string | null;
  photo_url: string | null;
  birth_date?: string | null;
  sort_order?: number;
  pii_masked?: boolean;
  system_key?: string | null;
  role?: string | null;
  active?: boolean | null;
  auth_provider?: string | null;
  pets?: Array<{
    id: string;
    name: string;
    breed: string | null;
    photo_url: string | null;
    link_role?: string;
  }>;
};

export type PetOwnerLink = Owner & { link_role?: string };

export type Pet = {
  id: string;
  owner_id: string | null;
  name: string;
  species: string;
  breed: string | null;
  breed_id?: string | null;
  breed_name?: string | null;
  age_years: number | null;
  life_date?: string | null;
  life_date_kind?: "birth" | "home" | string | null;
  sex: string | null;
  weight_kg: number | null;
  photo_url: string | null;
  allergies: string | null;
  vaccines: string | null;
  medical_notes: string | null;
  notes: string | null;
  sort_order?: number;
  owners?: Owner | null;
  owners_list?: PetOwnerLink[];
  has_history?: boolean;
};

export type Breed = {
  id: string;
  name: string;
  species: string;
  active: boolean;
  image_url?: string | null;
  breed_group?: string | null;
  panoleta_size?: string | null;
};

export type StorePurchase = {
  id: string;
  owner_id: string | null;
  pet_id: string | null;
  item_name: string;
  quantity: number;
  unit_price: number;
  total: number;
  purchased_at: string;
  notes: string | null;
};

export type PetHistoryItem = {
  id: string;
  kind: "appointment" | "store_purchase" | string;
  starts_at: string;
  status: string;
  price: number;
  notes: string | null;
  service_name: string | null;
  staff_name: string | null;
  quantity?: number;
  unit_price?: number;
  invoice_number?: string | null;
  paid_at?: string | null;
};

export type Staff = {
  id: string;
  full_name: string;
  role_title: string;
  specialty: string | null;
  shift_rate: number;
  payment_mode: string;
  commission_pct: number;
  pay_frequency?: string;
  fixed_pay_basis?: string;
  confirm_high_shift_rate?: boolean;
  active: boolean;
  photo_url: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  birth_date?: string | null;
  hired_at?: string | null;
  skills?: string[];
  user_id?: string | null;
  attends_spa?: boolean;
  location_ids?: string[];
  home_location_id?: string | null;
};

export type StaffPayTerm = {
  id: string;
  staff_id: string;
  effective_from: string;
  effective_to: string | null;
  payment_mode: string;
  shift_rate: number;
  commission_pct: number;
  fixed_pay_basis?: string;
  note?: string | null;
};

export type PayrollPreview = {
  staff_id: string;
  staff_name: string;
  frequency: string;
  period_start: string;
  period_end: string;
  hired_at?: string | null;
  segments: {
    from: string;
    to: string;
    payment_mode: string | null;
    worked_days: number;
    shift_pay: number;
    sales_base: number;
    commission: number;
    commission_source?: string;
    subtotal: number;
    commission_pct?: number;
    shift_rate?: number;
    fixed_pay_basis?: string | null;
  }[];
  items?: {
    kind: string;
    id: string;
    date: string;
    label: string;
    status?: string;
    service_amount: number;
    extras_amount: number;
  }[];
  already_paid?: {
    id: string;
    period_start: string;
    period_end: string;
    status: string;
    total: number;
  } | null;
  total: number;
};

export type AppNotification = {
  id: string;
  title: string;
  body: string;
  kind: string;
  meta?: unknown;
  read_at: string | null;
  created_at: string;
};

export type CalendarRequest = {
  id: string;
  staff_id: string;
  staff_name?: string;
  day_date: string;
  status: string;
  reason?: string | null;
  appointments_count: number;
  created_at: string;
};

export type Service = {
  id: string;
  name: string;
  description: string | null;
  price: number | null;
  price_min?: number | null;
  price_max?: number | null;
  price_note?: string | null;
  price_pending?: boolean;
  duration_min: number;
  image_url: string | null;
  is_public: boolean;
  enabled?: boolean;
  is_addon?: boolean;
  sort_order: number;
  publish_at?: string | null;
  /** IDs de actividades del catálogo (bano, secado, cepillado, …) */
  activities?: string[];
  /** true si el servicio incluye accesorios configurados (texto genérico al cliente). */
  has_included_accessories?: boolean;
  client_inclusion_note?: string | null;
  uses_medicated?: boolean;
  uses_colorimetry?: boolean;
  category?: "spa" | "veterinary" | string;
};

export type ServiceActivityCatalogItem = {
  id: string;
  label: string;
  icon: string | null;
  sort_order: number;
  required_skills?: string[];
  active?: boolean;
};

export type Appointment = {
  id: string;
  pet_id: string | null;
  service_id: string | null;
  staff_id: string | null;
  starts_at: string;
  duration_min: number;
  status: string;
  price: number | null;
  price_pending?: boolean;
  /** Suma de extras vinculados a la cita (store_purchases.appointment_id). */
  extras_total?: number;
  extras_count?: number;
  notes: string | null;
  ready_at?: string | null;
  paid_at?: string | null;
  closed_at?: string | null;
  labor_cost?: number | null;
  staff_commission_pct?: number | null;
  photo_before_url: string | null;
  photo_after_url: string | null;
  pets?: (Pet & { owners?: Owner | null }) | null;
  services?: Service | null;
  staff?: Staff | null;
  location?: { id: string; name: string; is_primary?: boolean } | null;
  location_id?: string | null;
  reschedule_count?: number;
  reschedule_locked?: boolean;
  invoice_number?: string | null;
};

/** Total a cobrar: servicio + extras. */
export function appointmentChargeTotal(a: {
  price?: number | null;
  extras_total?: number | null;
}): number {
  return Number(a.price ?? 0) + Number(a.extras_total ?? 0);
}

export type InventoryItem = {
  id: string;
  name: string;
  category: string | null;
  module?: string | null;
  dispense_mode?: string | null;
  sku?: string | null;
  barcode?: string | null;
  photo_url: string | null;
  quantity: number;
  reserved?: number;
  available?: number;
  min_stock: number;
  purchase_price: number;
  sale_price: number;
  sale_price_unit?: number;
  margin_pct?: number;
  unit_kind?: string;
  pack_size?: number;
  pack_label?: string | null;
  channel?: string;
  staff_description?: string | null;
  sell_by_shoot?: boolean;
  shoot_markup?: number;
  portion_size?: number | null;
  portions_available?: number | null;
  dilution_enabled?: boolean | null;
  dilution_product?: number | null;
  dilution_water?: number | null;
  packages_on_hand?: number | null;
  accessory_type?: string | null;
  wear_every_n_uses?: number | null;
  wear_use_count?: number | null;
  wear_action?: string | null;
  wear_alert_pending?: boolean | null;
  consumption_mode?: string | null;
  expires_at: string | null;
  next_expires_at?: string | null;
  cost_value?: number;
  quantity_all?: number;
  stocked_here?: boolean;
  location_id?: string | null;
  reused?: boolean;
};

export type InventorySummary = {
  total_cost_value: number;
  item_count: number;
  out_of_stock: number;
  expiring_soon: number;
};

export type InventoryCategory = {
  id: string;
  name: string;
  sort_order?: number;
};

export type InventoryMovement = {
  id: string;
  item_id: string;
  delta: number;
  quantity_after: number;
  kind: string;
  note: string | null;
  created_at: string;
  actor_name?: string | null;
  actor_email?: string | null;
};

export type Sale = {
  id: string;
  owner_id: string | null;
  staff_id: string | null;
  location_id?: string | null;
  total: number;
  payment_method: string;
  sold_at: string;
  source?: "mostrador" | "cita" | string;
  status?: "activa" | "anulada" | string;
  appointment_id?: string | null;
  invoice_id?: string | null;
  invoice_number?: string | null;
  /** Comprobante vinculado (cita); null en muchas ventas hotel/mostrador. */
  payment_status?: string | null;
  appointment_paid_at?: string | null;
  ticket_status?: string | null;
  /** Concepto agregado y cobrado en la caja; ausente en citas y ventas sueltas. */
  concept?: string | null;
  pet_name?: string | null;
  service_name?: string | null;
  payment_method_label?: string | null;
  payment_evidence_url?: string | null;
  payment_commission?: number;
  discount?: number | string | null;
  payment_client_surcharge?: number;
  /** IVA congelado en la venta; 0 si se cobró sin IVA. */
  vat_amount?: number | string | null;
  vat_rate?: number | string | null;
  prices_include_vat?: boolean | null;
  owners?: Owner | null;
  staff?: Staff | null;
};

export type ClientChargeKind = "percent" | "fixed";

export type PaymentMethod = {
  id: string;
  code: string;
  label: string;
  require_evidence: boolean;
  /** Tarifa del medio (% y/o fijo). */
  charges_commission: boolean;
  commission_percent: number;
  commission_fixed: number;
  /** Cargo adicional al cliente (si off, la tarifa entra como costo). */
  client_charge_enabled?: boolean;
  client_charge_kind?: ClientChargeKind;
  client_charge_value?: number;
  /** Alias legacy de client_charge_enabled. */
  commission_pass_to_client?: boolean;
  active: boolean;
  sort_order: number;
};

export type AppUser = {
  id: string;
  email: string;
  full_name: string;
  role: string;
  active: boolean;
  activated_at: string | null;
  created_at: string;
  auth_provider?: "password" | "google" | "both" | string;
  photo_url?: string | null;
  modules?: string[];
  modules_custom?: boolean;
  modules_inherited?: string[];
  veterinary_capabilities?: string[];
  location_ids?: string[];
  locations_all?: boolean;
};

/** Landing (sin auth). */
export const publicServicesQuery = queryOptions({
  queryKey: ["services", "public"],
  queryFn: async () => {
    try {
      return await api<Service[]>("/services/public", { auth: false });
    } catch {
      return [];
    }
  },
});

/** Alias usado por la landing. */
export const servicesQuery = publicServicesQuery;

export const panelServicesQuery = queryOptions({
  queryKey: ["services", "all"],
  queryFn: () => api<Service[]>("/services"),
});

export const ownersQuery = queryOptions({
  queryKey: ["owners"],
  queryFn: () => api<Owner[]>("/owners"),
});

export const petsQuery = queryOptions({
  queryKey: ["pets"],
  queryFn: () => api<Pet[]>("/pets"),
});

export type PetsPage = {
  items: Pet[];
  total: number;
  limit: number;
  offset: number;
};

export const PETS_PAGE_SIZE = 12;

export function petsInfiniteQuery(search: string) {
  const q = search.trim();
  return infiniteQueryOptions({
    queryKey: ["pets", "infinite", q] as const,
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams({
        limit: String(PETS_PAGE_SIZE),
        offset: String(pageParam),
      });
      if (q) params.set("q", q);
      return api<PetsPage>(`/pets?${params}`);
    },
    initialPageParam: 0,
    getNextPageParam: (lastPage) => {
      const next = lastPage.offset + lastPage.items.length;
      return next < lastPage.total ? next : undefined;
    },
  });
}

export const breedsQuery = queryOptions({
  queryKey: ["breeds"],
  queryFn: () => api<Breed[]>("/breeds"),
});

export const staffQuery = queryOptions({
  queryKey: ["staff"],
  queryFn: () => api<Staff[]>("/staff"),
});

export async function getStaffSkillCatalog() {
  return api<{
    skills: { id: string; label: string }[];
    jobs?: { id: string; label: string }[];
    specialties?: string[];
    activities: { id: string; label: string }[];
  }>("/staff/skill-catalog");
}

export const notificationsQuery = queryOptions({
  queryKey: ["notifications"],
  queryFn: () => api<{ items: AppNotification[]; unread_count: number }>("/notifications"),
  refetchInterval: 60_000,
});

export async function createStaff(input: Partial<Staff> & { full_name: string }) {
  return api<Staff>("/staff", { method: "POST", body: input });
}

export async function updateStaff(
  id: string,
  input: Partial<Staff> & { open_new_pay_term?: boolean },
) {
  return api<Staff>(`/staff/${id}`, { method: "PATCH", body: input });
}

export async function updateMyStaffDisplay(role_title: string) {
  return api<Staff>("/staff/me", { method: "PATCH", body: { role_title } });
}

export async function deleteStaff(id: string) {
  await api(`/staff/${id}`, { method: "DELETE" });
}

export async function listStaffPayTerms(staffId: string) {
  return api<StaffPayTerm[]>(`/staff/${staffId}/pay-terms`);
}

export async function createStaffPayTerm(
  staffId: string,
  input: {
    effective_from: string;
    effective_to?: string | null;
    payment_mode: string;
    shift_rate: number;
    commission_pct: number;
    note?: string;
    fixed_pay_basis?: string;
    confirm_high_shift_rate?: boolean;
  },
) {
  return api<StaffPayTerm>(`/staff/${staffId}/pay-terms`, { method: "POST", body: input });
}

export async function getPayrollSettings() {
  return api<{ default_frequency: string }>("/payroll/settings");
}

export async function savePayrollSettings(default_frequency: string) {
  return api<{ default_frequency: string }>("/payroll/settings", {
    method: "PUT",
    body: { default_frequency },
  });
}

export async function previewPayroll(input: {
  staff_id: string;
  frequency?: string;
  period_start?: string;
  period_end?: string;
  anchor?: string;
}) {
  return api<PayrollPreview>("/payroll/preview", { method: "POST", body: input });
}

export async function closePayroll(input: {
  staff_id: string;
  frequency: string;
  period_start: string;
  period_end: string;
  notes?: string;
  mark_paid?: boolean;
}) {
  return api<PayrollPreview & { id: string; status: string }>("/payroll/close", {
    method: "POST",
    body: input,
  });
}

export async function listPayrollRuns(staffId?: string) {
  const q = staffId ? `?staff_id=${encodeURIComponent(staffId)}` : "";
  return api<
    {
      id: string;
      staff_id: string;
      staff_name: string;
      frequency: string;
      period_start: string;
      period_end: string;
      status: string;
      total: number;
      breakdown: unknown;
    }[]
  >(`/payroll/runs${q}`);
}

export async function listCalendarRequests(status = "pending") {
  return api<CalendarRequest[]>(`/staff/calendar-requests?status=${encodeURIComponent(status)}`);
}

export async function reviewCalendarRequest(
  id: string,
  input: { status: "approved" | "rejected"; review_note?: string; unassign_appointments?: boolean },
) {
  return api<{ ok: boolean }>(`/staff/calendar-requests/${id}/review`, {
    method: "POST",
    body: input,
  });
}

export async function deleteStaffCalendarDay(staffId: string, day: string, reason?: string) {
  const q = reason ? `?reason=${encodeURIComponent(reason)}` : "";
  return api<{ ok: boolean; requires_approval?: boolean; request_id?: string }>(
    `/staff/${staffId}/calendar/${day}${q}`,
    { method: "DELETE" },
  );
}

export async function upsertStaffCalendarDay(
  staffId: string,
  input: { day_date: string; kind: string; note?: string },
) {
  return api<{ ok: boolean }>(`/staff/${staffId}/calendar`, { method: "POST", body: input });
}

export async function markNotificationsRead(ids?: string[]) {
  return api<{ ok: boolean }>("/notifications/read", {
    method: "POST",
    body: ids ? { ids } : {},
  });
}

export async function getStaffWorkHours(staffId: string, onDate?: string, locationId?: string) {
  const q = new URLSearchParams();
  if (onDate) q.set("on_date", onDate);
  if (locationId) q.set("location_id", locationId);
  const qs = q.toString();
  return api<
    {
      id: string;
      weekday: number;
      start_time: string;
      end_time: string;
      note?: string | null;
      valid_from?: string | null;
      valid_to?: string | null;
      location_id?: string | null;
    }[]
  >(`/staff/${staffId}/work-hours${qs ? `?${qs}` : ""}`);
}

export async function getStaffWorkHoursHistory(staffId: string, locationId?: string) {
  const q = locationId ? `?location_id=${encodeURIComponent(locationId)}` : "";
  return api<
    {
      id: string;
      weekday: number;
      start_time: string;
      end_time: string;
      note?: string | null;
      valid_from?: string | null;
      valid_to?: string | null;
      created_at?: string;
      location_id?: string | null;
    }[]
  >(`/staff/${staffId}/work-hours/history${q}`);
}

export async function saveStaffWorkHours(
  staffId: string,
  hours: {
    weekday: number;
    start_time: string;
    end_time: string;
    note?: string;
    valid_from?: string | null;
    valid_to?: string | null;
  }[],
  locationId?: string,
) {
  return api(`/staff/${staffId}/work-hours`, {
    method: "PUT",
    body: { hours, location_id: locationId || undefined },
  });
}

export async function eligibleStaffForService(serviceId: string) {
  return api<{ service_id: string; items: Staff[] }>(`/services/${serviceId}/eligible-staff`);
}

export async function skillCatalog() {
  return api<{
    skills: { id: string; label: string }[];
    activities: { id: string; label: string }[];
  }>("/staff/skill-catalog");
}

export const serviceActivityCatalogQuery = queryOptions({
  queryKey: ["service-activity-catalog"],
  queryFn: () => api<ServiceActivityCatalogItem[]>("/services/activity-catalog"),
});

export const serviceActivityCatalogAdminQuery = queryOptions({
  queryKey: ["service-activity-catalog", "admin"],
  queryFn: () => api<ServiceActivityCatalogItem[]>("/services/activity-catalog/all"),
});

export async function upsertServiceActivity(input: {
  id: string;
  label: string;
  icon?: string | null;
  sort_order: number;
  required_skills: string[];
  active?: boolean;
}) {
  return api<ServiceActivityCatalogItem>("/services/activity-catalog", {
    method: "PUT",
    body: input,
  });
}

export async function deactivateServiceActivity(id: string) {
  return api<void>(`/services/activity-catalog/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export const appointmentsQuery = queryOptions({
  queryKey: ["appointments"],
  queryFn: () => api<Appointment[]>("/appointments"),
});

export const inventoryQuery = queryOptions({
  queryKey: ["inventory", "all"] as const,
  queryFn: () => api<InventoryItem[]>("/inventory"),
});

export function inventoryAtLocationQuery(locationId: string) {
  return queryOptions({
    queryKey: ["inventory", locationId] as const,
    queryFn: () => api<InventoryItem[]>(`/inventory?location_id=${encodeURIComponent(locationId)}`),
    enabled: !!locationId,
  });
}

export const inventorySummaryQuery = queryOptions({
  queryKey: ["inventory", "summary", "all"] as const,
  queryFn: () => api<InventorySummary>("/inventory/summary"),
});

export function inventorySummaryAtLocationQuery(locationId: string) {
  return queryOptions({
    queryKey: ["inventory", "summary", locationId] as const,
    queryFn: () =>
      api<InventorySummary>(`/inventory/summary?location_id=${encodeURIComponent(locationId)}`),
    enabled: !!locationId,
  });
}

export const inventoryCategoriesQuery = queryOptions({
  queryKey: ["inventory", "categories"] as const,
  queryFn: () => api<InventoryCategory[]>("/inventory/categories"),
});

export const inventoryShopQuery = queryOptions({
  queryKey: ["inventory", "shop"],
  queryFn: () => api<InventoryItem[]>("/inventory/shop"),
});

export function inventoryShopAtLocationQuery(locationId: string) {
  return queryOptions({
    queryKey: ["inventory", "shop", locationId] as const,
    queryFn: () =>
      api<InventoryItem[]>(`/inventory/shop?location_id=${encodeURIComponent(locationId)}`),
    enabled: !!locationId,
  });
}

export const salesQuery = queryOptions({
  queryKey: ["sales"],
  queryFn: () => api<Sale[]>("/sales"),
});

export const paymentMethodsQuery = queryOptions({
  queryKey: ["payment-methods"],
  queryFn: () => api<PaymentMethod[]>("/payment-methods"),
});

export const paymentMethodsAdminQuery = queryOptions({
  queryKey: ["payment-methods", "admin"],
  queryFn: () => api<PaymentMethod[]>("/payment-methods?include_inactive=true"),
});

export async function createPaymentMethod(input: {
  label: string;
  code?: string;
  require_evidence?: boolean;
  charges_commission?: boolean;
  commission_percent?: number;
  commission_fixed?: number;
  client_charge_enabled?: boolean;
  client_charge_kind?: ClientChargeKind;
  client_charge_value?: number;
  commission_pass_to_client?: boolean;
  active?: boolean;
  sort_order?: number;
}) {
  return api<PaymentMethod>("/payment-methods", { method: "POST", body: input });
}

export async function patchPaymentMethod(
  id: string,
  input: {
    label?: string;
    require_evidence?: boolean;
    charges_commission?: boolean;
    commission_percent?: number;
    commission_fixed?: number;
    client_charge_enabled?: boolean;
    client_charge_kind?: ClientChargeKind;
    client_charge_value?: number;
    commission_pass_to_client?: boolean;
    active?: boolean;
    sort_order?: number;
  },
) {
  return api<PaymentMethod>(`/payment-methods/${id}`, { method: "PATCH", body: input });
}

export async function createBoldPaymentLink(input: {
  amount: number;
  description?: string;
  reference?: string;
  appointment_id?: string;
  sale_id?: string;
}) {
  return api<{
    url: string;
    payment_link: string;
    reference: string;
    amount: number;
  }>("/payments/bold/payment-link", { method: "POST", body: input });
}

export async function fetchBoldPaymentStatus() {
  return api<{
    checkout_configured: boolean;
    pos_configured: boolean;
    env: string;
    confirm_modes?: Record<string, string>;
  }>("/payments/bold/status");
}

export async function fetchBoldPaymentLink(linkId: string) {
  return api<{
    payment_link: string;
    status: string;
    total: number | null;
    reference: string | null;
    transaction_id: string | null;
    payment_method: string | null;
    is_sandbox: boolean | null;
    paid: boolean;
    process_result?: string | null;
  }>(`/payments/bold/payment-link/${encodeURIComponent(linkId)}`);
}

export async function deletePaymentMethod(id: string) {
  await api(`/payment-methods/${id}`, { method: "DELETE" });
}

export const appUsersQuery = queryOptions({
  queryKey: ["app-users"],
  queryFn: () => api<AppUser[]>("/auth/users"),
});

export type MailPrefItem = {
  key: string;
  name: string;
  enabled: boolean;
  template_enabled?: boolean;
};

export async function getMyMailPrefs() {
  return api<{ items: MailPrefItem[] }>("/me/mail-prefs");
}

export async function putMyMailPrefs(items: { key: string; enabled: boolean }[]) {
  return api<{ items: MailPrefItem[] }>("/me/mail-prefs", { method: "PUT", body: { items } });
}

export type AuditEntry = {
  id: string;
  actor_email: string | null;
  action: string;
  action_label?: string;
  entity_type: string;
  entity_label?: string;
  entity_id: string | null;
  created_at: string;
  summary?: string;
  meta?: unknown;
  before_data?: Record<string, unknown> | null;
  after_data?: Record<string, unknown> | null;
};

export type AuditPage = {
  items: AuditEntry[];
  total: number;
  limit: number;
  offset: number;
};

export function auditQuery(limit = 10, offset = 0) {
  return queryOptions({
    queryKey: ["audit", limit, offset],
    queryFn: () => api<AuditPage>(`/audit?limit=${limit}&offset=${offset}`),
  });
}

export type BusinessHourDay = {
  weekday: number;
  label: string;
  is_open: boolean;
  open_time: string;
  close_time: string;
  slots_per_hour: number;
};

export type PublicBusinessHours = {
  timezone: string;
  location_id?: string | null;
  open_now: boolean;
  today: {
    weekday: number;
    label: string;
    is_open: boolean;
    open_time: string;
    close_time: string;
  };
  days: {
    weekday: number;
    label: string;
    is_open: boolean;
    open_time: string;
    close_time: string;
  }[];
};

export async function getPublicBusinessHours(locationId?: string) {
  const q = locationId ? `?location_id=${encodeURIComponent(locationId)}` : "";
  return api<PublicBusinessHours>(`/settings/business-hours/public${q}`, { auth: false });
}

export async function getBusinessHours(locationId?: string) {
  const q = locationId ? `?location_id=${encodeURIComponent(locationId)}` : "";
  return api<{ days: BusinessHourDay[]; location_id?: string | null }>(
    `/settings/business-hours${q}`,
  );
}

export async function putBusinessHours(
  days: Omit<BusinessHourDay, "label">[],
  locationId?: string,
) {
  const q = locationId ? `?location_id=${encodeURIComponent(locationId)}` : "";
  return api<{ days: BusinessHourDay[] }>(`/settings/business-hours${q}`, {
    method: "PUT",
    body: { days },
  });
}

export type NextSlot = {
  starts_at: string;
  starts_at_local?: string;
  band_end_local?: string;
  slots_used: number;
  slots_per_hour: number;
  weekday: number;
  label: string;
};

export async function fetchNextAppointmentSlot(opts?: {
  service_id?: string;
  duration_min?: number;
  location_id?: string;
}) {
  const q = new URLSearchParams();
  if (opts?.service_id) q.set("service_id", opts.service_id);
  if (opts?.duration_min != null) q.set("duration_min", String(opts.duration_min));
  if (opts?.location_id) q.set("location_id", opts.location_id);
  const qs = q.toString();
  return api<NextSlot>(`/appointments/next-slot${qs ? `?${qs}` : ""}`);
}

export type WeekSlot = {
  hour: number;
  label: string;
  status: "closed" | "available" | "full";
  capacity: number;
  used: number;
  remaining: number;
  occupied_kind: "dog" | "cat" | "mixed" | null;
};

export type WeekDaySlots = {
  date: string;
  weekday: number;
  label: string;
  is_open: boolean;
  slots: WeekSlot[];
};

export type WeekSlotsResponse = {
  week_start: string;
  week_end: string;
  hours: string[];
  days: WeekDaySlots[];
};

export function weekSlotsQuery(weekStart: string, locationId?: string) {
  return queryOptions({
    queryKey: ["appointments", "week-slots", weekStart, locationId ?? ""] as const,
    queryFn: () => {
      const q = new URLSearchParams({ week_start: weekStart });
      if (locationId) q.set("location_id", locationId);
      return api<WeekSlotsResponse>(`/appointments/week-slots?${q.toString()}`);
    },
  });
}

export function petHistoryQuery(petId: string) {
  return queryOptions({
    queryKey: ["pets", petId, "history"],
    queryFn: () => api<PetHistoryItem[]>(`/pets/${petId}/history`),
    enabled: !!petId,
  });
}

export async function createOwner(input: Partial<Owner> & { full_name: string }) {
  return api<Owner>("/owners", { method: "POST", body: input });
}

export async function updateOwner(id: string, input: Partial<Owner>) {
  return api<Owner>(`/owners/${id}`, { method: "PATCH", body: input });
}

export async function fetchMyOwner() {
  return api<Owner & { profile_complete?: boolean }>("/owners/me");
}

export async function updateMyOwner(input: {
  full_name?: string;
  phone: string;
  address: string;
  whatsapp?: string;
  document_type: string;
  document_id: string;
  birth_date?: string | null;
}) {
  return api<Owner & { profile_complete?: boolean }>("/owners/me", {
    method: "PATCH",
    body: input,
  });
}

export async function setOwnerPets(id: string, pet_ids: string[]) {
  return api<Owner>(`/owners/${id}/pets`, { method: "PUT", body: { pet_ids } });
}

export async function deleteOwner(id: string, opts?: { confirmOrphan?: boolean }) {
  const q = opts?.confirmOrphan ? "?confirm_orphan=true" : "";
  await api(`/owners/${id}${q}`, { method: "DELETE" });
}

export async function createPet(input: Partial<Pet> & { name: string; owner_ids?: string[] }) {
  return api<Pet>("/pets", { method: "POST", body: input });
}

export async function updatePet(id: string, input: Partial<Pet> & { owner_ids?: string[] }) {
  return api<Pet>(`/pets/${id}`, { method: "PATCH", body: input });
}

export async function deletePet(id: string) {
  await api(`/pets/${id}`, { method: "DELETE" });
}

export async function createBreed(input: { name: string; species?: string; active?: boolean }) {
  return api<Breed>("/breeds", { method: "POST", body: input });
}

export async function updateBreed(id: string, input: Partial<Breed>) {
  return api<Breed>(`/breeds/${id}`, { method: "PATCH", body: input });
}

export async function deleteBreed(id: string) {
  await api(`/breeds/${id}`, { method: "DELETE" });
}

export async function importBreedsCsv(file: File) {
  const fd = new FormData();
  fd.append("file", file);
  const token = getToken();
  const res = await fetch(`${getApiBase()}/breeds/import`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    credentials: "include",
    body: fd,
  });
  if (!res.ok) {
    let message = res.statusText;
    let detail: unknown = message;
    try {
      const j = (await res.json()) as { detail?: unknown };
      detail = j.detail ?? message;
      if (typeof j.detail === "string") message = j.detail;
    } catch {
      /* ignore */
    }
    throw new ApiError(res.status, message, detail);
  }
  return (await res.json()) as {
    created: number;
    updated: number;
    skipped: number;
    errors: string[];
  };
}

export async function getMyStaff() {
  return api<{
    id: string;
    full_name: string;
    email?: string | null;
    active: boolean;
  } | null>("/staff/me");
}

export async function createStorePurchase(input: {
  item_name: string;
  owner_id?: string | null;
  pet_id?: string | null;
  quantity?: number;
  unit_price?: number;
  notes?: string | null;
}) {
  return api<StorePurchase>("/store-purchases", { method: "POST", body: input });
}

export async function inviteAppUser(input: {
  email: string;
  full_name: string;
  role: string;
  location_ids?: string[];
}) {
  return api<{ ok: boolean; message: string; email?: string }>("/auth/users", {
    method: "POST",
    body: input,
  });
}

export type BusinessSettings = {
  trade_name: string;
  slogan: string;
  address: string;
  city?: string | null;
  region?: string | null;
  address_reference?: string | null;
  maps_url?: string | null;
  show_address_public?: boolean;
  whatsapp: string;
  phone?: string | null;
  location_name?: string | null;
  location_id?: string | null;
  location_code?: string | null;
  locations_count?: number;
  logo_url?: string | null;
  theme_id?: string | null;
  short_name?: string | null;
  brand_name?: string | null;
  descriptor?: string | null;
  identity_styles?: IdentityStyles | null;
  barcode_scanner_enabled?: boolean;
  barcode_scanner_mode?: string;
  barcode_suffix?: string;
  contact_email?: string | null;
  site_url?: string | null;
  legal_effective_from?: string | null;
  privacy_url?: string | null;
  terms_url?: string | null;
  privacy_pdf_url?: string | null;
  terms_pdf_url?: string | null;
  /** Orden del menú lateral del panel (ids de `panel-nav-order.ts`). */
  panel_nav_order?: string[] | null;
  /** Emisor del comprobante PDF (solo admin edita). */
  legal_name?: string | null;
  tax_id?: string | null;
  instagram?: string | null;
  vat_responsible?: boolean | null;
  /** Tarifa de IVA en % (ej. 19); aplica solo si vat_responsible. */
  vat_rate?: number | null;
  prices_include_vat?: boolean;
  /** Solo admin: preparación FE. No sale a cliente ni colaborador. */
  dian_fe_prep?: boolean;
  dian_resolution_number?: string | null;
  dian_prefix?: string | null;
  dian_range_from?: number | null;
  dian_range_to?: number | null;
  dian_valid_from?: string | null;
  dian_valid_to?: string | null;
  updated_at?: string | null;
};

export type HomeNewsItem = {
  id: string;
  kind: "html" | "image";
  title: string;
  html?: string | null;
  image_url?: string | null;
  active?: boolean;
  sort?: number;
};

export type HomeVideoItem = {
  id: string;
  title: string;
  embed_url: string;
  active?: boolean;
  sort?: number;
};

export type HomeContent = {
  news: HomeNewsItem[];
  client_videos: HomeVideoItem[];
  section_order?: string[];
  hero?: HomeHero | null;
  updated_at?: string | null;
};

export type PublicLocation = {
  id: string;
  name: string;
  is_primary: boolean;
  phone: string;
  whatsapp: string;
  show_address_public: boolean;
  address: string;
  city: string;
  region: string;
  address_reference: string;
  maps_url: string;
  hours?: PublicBusinessHours;
};

export type PublicBusinessSettings = Pick<
  BusinessSettings,
  | "trade_name"
  | "slogan"
  | "address"
  | "city"
  | "region"
  | "address_reference"
  | "maps_url"
  | "show_address_public"
  | "whatsapp"
  | "phone"
  | "location_name"
  | "logo_url"
  | "theme_id"
  | "short_name"
  | "brand_name"
  | "descriptor"
  | "identity_styles"
  | "contact_email"
  | "site_url"
  | "legal_effective_from"
  | "privacy_url"
  | "terms_url"
  | "privacy_pdf_url"
  | "terms_pdf_url"
> & {
  locations?: PublicLocation[];
};

export async function getBusinessSettings() {
  return api<BusinessSettings>("/settings/business");
}

export async function getPublicBusinessSettings() {
  return api<PublicBusinessSettings>("/settings/business/public", { auth: false });
}

export async function patchBusinessSettings(input: Partial<BusinessSettings>) {
  return api<BusinessSettings>("/settings/business", { method: "PATCH", body: input });
}

export type SpaLocation = {
  id: string;
  code: string;
  name: string;
  address: string;
  city: string;
  region: string;
  address_reference: string;
  maps_url: string;
  show_address_public: boolean;
  phone: string;
  whatsapp: string;
  active: boolean;
  is_primary: boolean;
};

export async function getLocations() {
  return api<{
    items: SpaLocation[];
    active_count: number;
    show_selector: boolean;
    max_locations: number;
    can_create: boolean;
  }>("/locations");
}

export async function getPublicLocations() {
  return api<{ items: SpaLocation[]; active_count: number; show_selector: boolean }>(
    "/locations/public",
    { auth: false },
  );
}

export async function createLocation(input: {
  name: string;
  address?: string;
  city?: string;
  region?: string;
  address_reference?: string;
  maps_url?: string;
  phone?: string;
  whatsapp?: string;
  show_address_public?: boolean;
}) {
  return api<SpaLocation>("/locations", { method: "POST", body: input });
}

export async function patchLocation(id: string, input: Partial<SpaLocation>) {
  return api<SpaLocation>(`/locations/${id}`, { method: "PATCH", body: input });
}

export async function getPublicHomeContent() {
  return api<HomeContent>("/settings/home/public", { auth: false });
}

export async function getHomeContent() {
  return api<HomeContent>("/settings/home");
}

export async function putHomeContent(input: {
  news?: HomeNewsItem[];
  client_videos?: HomeVideoItem[];
  section_order?: string[];
  hero?: HomeHero;
}) {
  return api<HomeContent>("/settings/home", { method: "PUT", body: input });
}

export type MailSettings = {
  smtp_host: string;
  smtp_port: number;
  smtp_user: string;
  smtp_from: string;
  smtp_tls: boolean;
  smtp_configured: boolean;
  password_set: boolean;
  sending_enabled?: boolean;
  delivery_active?: boolean;
  delivery_blocked_reasons?: string[];
  from_alias_allowed?: boolean;
  source: string;
  app_env?: string;
  backup?: string;
};

export async function getMailSettings() {
  return api<MailSettings>("/settings/mail");
}

export async function putMailSettings(input: {
  smtp_host?: string;
  smtp_port?: number;
  smtp_user?: string;
  smtp_from?: string;
  smtp_tls?: boolean;
  smtp_password?: string;
  sending_enabled?: boolean;
}) {
  return api<MailSettings>("/settings/mail", { method: "PUT", body: input });
}

export async function sendMailTest(input?: { to?: string; template_key?: string }) {
  return api<{
    ok: boolean;
    sent: boolean;
    to: string;
    template_key: string;
    subject?: string;
    reason?: string | null;
  }>("/settings/mail/test", { method: "POST", body: input || {} });
}

export async function patchAppUser(
  id: string,
  input: { role?: string; active?: boolean; full_name?: string; location_ids?: string[] },
) {
  return api<AppUser>(`/auth/users/${id}`, { method: "PATCH", body: input });
}

export async function resetAppUserPassword(id: string, password: string) {
  return api<{ ok: boolean; email: string }>(`/auth/users/${id}/reset-password`, {
    method: "POST",
    body: { password },
  });
}

export async function forceActivateAppUser(id: string, password: string) {
  return api<{ ok: boolean; email: string; message: string }>(`/auth/users/${id}/force-activate`, {
    method: "POST",
    body: { password },
  });
}

export async function deleteAppUser(id: string) {
  return api<{ ok: boolean; message: string; label?: string }>(`/auth/users/${id}`, {
    method: "DELETE",
  });
}

export async function fetchRoleModules() {
  return api<{
    profiles: { role: string; label: string; modules: string[] }[];
  }>("/settings/role-modules");
}

export async function saveRoleModules(role: string, modules: string[]) {
  return api<{ role: string; modules: string[] }>("/settings/role-modules", {
    method: "PUT",
    body: { role, modules },
  });
}

export async function saveUserModules(
  userId: string,
  input: { inherit: true } | { inherit?: false; modules: string[] },
) {
  return api<{
    user_id: string;
    role: string;
    modules: string[];
    modules_custom: boolean;
    modules_inherited: string[];
  }>(`/auth/users/${userId}/modules`, { method: "PUT", body: input });
}

export async function saveVeterinaryCapabilities(userId: string, capabilities: string[]) {
  return api<{ user_id: string; veterinary_capabilities: string[] }>(
    `/auth/users/${userId}/veterinary-capabilities`,
    { method: "PUT", body: { capabilities } },
  );
}

export async function createSale(input: {
  owner_id: string | null;
  staff_id: string | null;
  location_id?: string | null;
  payment_method: string;
  payment_evidence_url?: string | null;
  service_id?: string | null;
  lines?: { inventory_item_id: string; quantity: number }[];
  coupon_code?: string | null;
  promotion_id?: string | null;
  loyalty_reward_id?: string | null;
}) {
  return api<Sale>("/sales", { method: "POST", body: input });
}

export async function updateAppointmentStatus(
  id: string,
  status: string,
  extra?: {
    price?: number;
    medicated_declared?: boolean;
    colorimetry_declared?: boolean;
    visit_care_lines?: {
      inventory_item_id: string;
      quantity: number;
      material_role: string;
    }[];
    cancel_reason?: string;
  },
) {
  await api(`/appointments/${id}/status`, {
    method: "PATCH",
    body: {
      status,
      ...(extra?.price != null ? { price: extra.price } : {}),
      ...(extra?.medicated_declared != null
        ? { medicated_declared: extra.medicated_declared }
        : {}),
      ...(extra?.colorimetry_declared != null
        ? { colorimetry_declared: extra.colorimetry_declared }
        : {}),
      ...(extra?.visit_care_lines?.length ? { visit_care_lines: extra.visit_care_lines } : {}),
      ...(extra?.cancel_reason ? { cancel_reason: extra.cancel_reason } : {}),
    },
  });
}

export async function updateAppointment(
  id: string,
  input: {
    pet_id?: string;
    service_id?: string;
    staff_id?: string | null;
    location_id?: string | null;
    starts_at?: string;
    duration_min?: number;
    notes?: string | null;
    status?: string;
    price?: number;
    medicated_declared?: boolean;
    colorimetry_declared?: boolean;
    visit_care_lines?: {
      inventory_item_id: string;
      quantity: number;
      material_role: string;
    }[];
    cancel_reason?: string;
  },
) {
  return api<Appointment & { email_notifications?: { sent: boolean; email?: string }[] }>(
    `/appointments/${id}`,
    { method: "PATCH", body: input },
  );
}

export async function notifyAppointmentUpdate(appointmentId: string) {
  return api<{
    ok: boolean;
    template_key: string;
    when_label: string;
    context: Record<string, string>;
    email_notifications: { sent: boolean; email?: string; full_name?: string }[];
  }>(`/appointments/${appointmentId}/notify-update`, { method: "POST", body: {} });
}

export type EmailTemplate = {
  key: string;
  name: string;
  subject: string;
  body_html: string;
  body_text: string;
  enabled?: boolean;
  system?: boolean;
  updated_at?: string | null;
};

export async function listEmailTemplates(module?: string) {
  const q = module ? `?module=${encodeURIComponent(module)}` : "";
  return api<{ items: EmailTemplate[]; variables: string[] }>(`/email-templates${q}`);
}

export async function getEmailTemplate(key: string) {
  return api<EmailTemplate & { variables: string[] }>(`/email-templates/${key}`);
}

export async function createEmailTemplate(name = "Nueva plantilla") {
  return api<EmailTemplate>("/email-templates", { method: "POST", body: { name } });
}

export async function saveEmailTemplate(
  key: string,
  input: {
    name?: string;
    subject: string;
    body_html: string;
    body_text?: string;
    enabled?: boolean;
  },
) {
  return api<EmailTemplate>(`/email-templates/${key}`, { method: "PUT", body: input });
}

export async function patchEmailTemplateEnabled(key: string, enabled: boolean) {
  return api<EmailTemplate>(`/email-templates/${key}`, { method: "PATCH", body: { enabled } });
}

export async function deleteEmailTemplate(key: string) {
  return api<{ ok: boolean; key: string }>(`/email-templates/${key}`, { method: "DELETE" });
}

export async function previewEmailTemplate(
  key: string,
  input: {
    subject?: string;
    body_html?: string;
    body_text?: string;
    sample?: Record<string, string>;
  },
) {
  return api<{ subject: string; body_html: string; body_text: string }>(
    `/email-templates/${key}/preview`,
    { method: "POST", body: input },
  );
}

export async function deleteAppointment(id: string) {
  await api(`/appointments/${id}`, { method: "DELETE" });
}

export type AppointmentExtra = {
  id: string;
  appointment_id: string | null;
  pet_id: string | null;
  owner_id: string | null;
  item_name: string;
  quantity: number;
  unit_price: number;
  total: number;
  notes?: string | null;
  line_kind?: string | null;
  material_role?: string | null;
  shoot_ml?: number | null;
  price_status?: string | null;
  request_address?: string | null;
  request_note?: string | null;
};

export async function fetchAppointmentWhatsAppLinks(appointmentId: string) {
  return api<{
    items: { owner_id?: string; full_name?: string | null; link: string }[];
    missing: { owner_id?: string; full_name?: string | null }[];
    pet_name?: string | null;
  }>(`/appointments/${encodeURIComponent(appointmentId)}/whatsapp-links`);
}

export async function listAppointmentExtras(appointmentId: string) {
  return api<AppointmentExtra[]>(`/appointments/${appointmentId}/extras`);
}

export async function fetchAuthPdf(path: string): Promise<{ blob: Blob; filename: string }> {
  const token = getToken();
  const res = await fetch(`${getApiBase()}${path}`, {
    headers: {
      Accept: "application/pdf",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    credentials: "include",
  });
  if (!res.ok) {
    let message = res.statusText || `Error ${res.status}`;
    try {
      const raw = await res.text();
      if (raw.trim()) {
        try {
          const j = JSON.parse(raw) as { detail?: unknown };
          if (typeof j.detail === "string") message = j.detail;
        } catch {
          message = raw.trim();
        }
      }
    } catch {
      /* ignore */
    }
    throw new ApiError(res.status, message);
  }
  const blob = await res.blob();
  const header = res.headers.get("content-disposition") || "";
  const match = header.match(/filename\*?=(?:UTF-8''|")?([^";]+)/i);
  const filename = match ? decodeURIComponent(match[1].replace(/"/g, "")) : "comprobante.pdf";
  return { blob, filename };
}

export async function openAppointmentInvoice(
  appointmentId: string,
  mode: "view" | "download" = "view",
) {
  const { blob, filename } = await fetchAuthPdf(
    `/appointments/${encodeURIComponent(appointmentId)}/invoice`,
  );
  return openPdfBlob(blob, filename, mode);
}

export async function openSaleInvoice(saleId: string, mode: "view" | "download" = "view") {
  const { blob, filename } = await fetchAuthPdf(`/sales/${encodeURIComponent(saleId)}/invoice`);
  return openPdfBlob(blob, filename, mode);
}

function openPdfBlob(blob: Blob, filename: string, mode: "view" | "download") {
  const url = URL.createObjectURL(blob);
  if (mode === "download") {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
  } else {
    window.open(url, "_blank", "noopener");
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function getSale(saleId: string) {
  return api<Sale & { items: SaleItem[]; has_invoice?: boolean }>(`/sales/${saleId}`);
}

export type SaleItem = {
  id: string;
  description: string;
  quantity: number;
  unit_price: number;
  service_id?: string | null;
  item_id?: string | null;
};

export type AntipulgasCoat = {
  code: string;
  name: string;
  multiplier: number;
};

export type AntipulgasBand = {
  weight_from_kg: number;
  weight_to_kg: number | null;
  base_price: number;
  uses: number;
};

export type AntipulgasOffer = {
  name: string;
  inventory_item_id: string | null;
  inventory_item_name: string | null;
  pet_name: string | null;
  weight_kg: number | null;
  coat_code: string | null;
  coats: AntipulgasCoat[];
  bands: AntipulgasBand[];
  applied: boolean;
  charge: number | null;
  uses: number | null;
  unit_cost: number;
  unit_kind?: string | null;
};

export type AntipulgasConfig = {
  inventory_item_id: string | null;
  inventory_item_name: string | null;
  unit_kind: string;
  bands: AntipulgasBand[];
  coats: AntipulgasCoat[];
};

export async function fetchAntipulgasConfig() {
  return api<AntipulgasConfig>("/inventory/antipulgas");
}

export async function saveAntipulgasConfig(input: {
  inventory_item_id: string;
  bands: { weight_from_kg: number; base_price: number; uses: number }[];
  coats: { code: string; multiplier: number }[];
}) {
  return api<AntipulgasConfig>("/inventory/antipulgas", { method: "PUT", body: input });
}

export async function fetchAntipulgas(appointmentId: string) {
  return api<AntipulgasOffer>(`/appointments/${appointmentId}/antipulgas`);
}

export async function applyAntipulgas(
  appointmentId: string,
  input: { weight_kg: number; coat_code: string },
) {
  return api<{
    charge: number;
    uses: number;
    base_price: number;
    multiplier: number;
    internal_cost: number;
    label: string;
  }>(`/appointments/${appointmentId}/antipulgas`, { method: "PUT", body: input });
}

export async function clearAntipulgas(appointmentId: string) {
  await api(`/appointments/${appointmentId}/antipulgas`, { method: "DELETE" });
}

export async function addAppointmentExtra(
  appointmentId: string,
  input: { item_name: string; quantity?: number; unit_price?: number },
) {
  return api<AppointmentExtra & { email_notifications?: { sent: boolean; email?: string }[] }>(
    `/appointments/${appointmentId}/extras`,
    { method: "POST", body: input },
  );
}

export async function updateAppointmentExtra(
  appointmentId: string,
  extraId: string,
  input: { quantity?: number; unit_price?: number },
) {
  return api<AppointmentExtra>(`/appointments/${appointmentId}/extras/${extraId}`, {
    method: "PATCH",
    body: input,
  });
}

export async function deleteAppointmentExtra(appointmentId: string, extraId: string) {
  await api(`/appointments/${appointmentId}/extras/${extraId}`, { method: "DELETE" });
}

export async function markAppointmentReady(appointmentId: string) {
  return api<{ ok?: boolean; ready_at?: string; paid_at?: string | null; status?: string }>(
    `/appointments/${appointmentId}/mark-ready`,
    { method: "POST" },
  );
}

export async function getPaymentPreview(appointmentId: string) {
  return api<PaymentPreview>(`/appointments/${appointmentId}/payment-preview`);
}

export async function markAppointmentPaid(appointmentId: string, input: MarkPaidInput) {
  return api<MarkPaidResult>(`/appointments/${appointmentId}/mark-paid`, {
    method: "POST",
    body: input,
  });
}

export async function completeAppointment(
  id: string,
  input: {
    bold_payment_confirmed?: boolean;
    bold_channel?: "link" | "device";
    include_service?: boolean;
    service_price?: number;
    lines?: { name: string; quantity: number; unit_price: number }[];
    notes?: string | null;
    payment_method: string;
    payment_evidence_url?: string | null;
    payment_status?: string;
    coupon_code?: string | null;
    loyalty_reward_id?: string | null;
    promotion_id?: string | null;
  },
) {
  return api<{
    ok: boolean;
    invoice_number: string;
    invoice_id?: string;
    sale_id?: string;
    total: number;
    labor_cost?: number;
    materials_cost?: number | null;
    contribution_margin?: number;
    misc: { id: string; name: string; quantity: number; unit_price: number; total: number }[];
    email_notifications: {
      owner_id?: string;
      full_name?: string;
      email?: string | null;
      sent: boolean;
      reason?: string;
    }[];
    owners: { id?: string; full_name?: string; email?: string | null }[];
    smtp_configured?: boolean;
    email_queued?: boolean;
    invoice_send_reason?: string | null;
    invoice_pdf?: string;
  }>(`/appointments/${id}/complete`, { method: "POST", body: input });
}

export async function upsertService(
  input: Partial<Service> & { name: string; id?: string; publish_at?: string | null },
) {
  return api<Service>("/services", {
    method: "PUT",
    body: {
      id: input.id,
      name: input.name,
      description: input.description ?? null,
      price: input.price ?? 0,
      price_min: input.price_min ?? null,
      price_max: input.price_max ?? null,
      price_note: input.price_note ?? null,
      duration_min: input.duration_min ?? 60,
      image_url: input.image_url ?? null,
      is_public: input.is_public ?? true,
      enabled: input.enabled ?? true,
      sort_order: input.sort_order ?? 0,
      publish_at: input.publish_at ?? null,
      activities: input.activities ?? [],
      uses_medicated: Boolean(input.uses_medicated),
      uses_colorimetry: Boolean(input.uses_colorimetry),
      category: input.category ?? "spa",
    },
  });
}

export async function deleteService(id: string) {
  await api(`/services/${id}`, { method: "DELETE" });
}

export async function reorderServices(ordered_ids: string[]) {
  return api<{ ok: boolean }>("/services/reorder", {
    method: "PUT",
    body: { ordered_ids },
  });
}

export type MaterialRole = {
  id: string;
  label: string;
  sort_order: number;
  default_unit: string;
  allows_optional: boolean;
};

export type ServiceMaterial = {
  service_id: string;
  material_role: string;
  inventory_item_id: string | null;
  is_required: boolean;
  is_optional: boolean;
  staff_description?: string | null;
  reference_qty?: number | null;
  ratio_group?: string | null;
  ratio_numerator?: number | null;
  ratio_denominator?: number | null;
  dilution_num?: number | null;
  dilution_den?: number | null;
  sort_order: number;
  material_label?: string;
  default_unit?: string;
  allows_optional?: boolean;
  inventory_item_name?: string | null;
  inventory_sku?: string | null;
  unit_kind?: string | null;
  pack_size?: number | null;
  purchase_price?: number | null;
  consumption_mode?: string | null;
  item_consumption_mode?: string | null;
  profile_curve?: string | null;
};

export type BreedBathProfile = {
  breed_id: string;
  breed_name: string;
  species: string;
  active?: boolean | null;
  panoleta_size?: string | null;
  price_min: number | null;
  price_max: number | null;
  ml_shampoo: number | null;
  ml_conditioner: number | null;
  updated_at?: string | null;
};

export type MaterialEstimateLine = {
  material_role: string;
  material_label: string;
  inventory_item_id: string | null;
  inventory_item_name: string | null;
  inventory_sku?: string | null;
  staff_description?: string | null;
  display_label?: string;
  quantity: number;
  quantity_unit: string;
  unit_cost: number;
  line_cost: number;
  enabled: boolean;
  is_optional: boolean;
  missing_profile?: boolean;
  is_shoot?: boolean;
  shoot_markup?: number | null;
  line_charge?: number | null;
  offers_shoot?: boolean;
  shoot_preview_charge?: number | null;
  included_in_service?: boolean;
  is_accessory?: boolean;
  accessory_type?: string | null;
  /** Ml de mezcla del perfil (antes de dilución). */
  mix_quantity?: number | null;
  dilution_product?: number | null;
  dilution_water?: number | null;
  consumption_mode?: string;
  profile_curve?: string | null;
  estimated_qty?: number;
  actual_qty?: number;
  used?: boolean;
  stock_qty?: number;
};

export type MaterialEstimate = {
  breed_id: string | null;
  has_profile: boolean;
  pet_sex?: string | null;
  price_hint: { price_min?: number; price_max?: number };
  lines: MaterialEstimateLine[];
  total_material_cost: number;
  total_included_cost?: number;
  total_shoot_charge?: number;
  warnings: string[];
  selections?: Record<string, boolean>;
  appointment_status?: string;
  pet_name?: string;
};

export type BreedPriceHint = {
  has_profile: boolean;
  breed_id?: string | null;
  breed_name?: string | null;
  price_min?: number | null;
  price_max?: number | null;
};

export function breedPriceHintQuery(petId: string | null | undefined) {
  return queryOptions({
    queryKey: ["breed-price-hint", petId],
    queryFn: () => api<BreedPriceHint>(`/pets/${petId}/breed-price-hint`),
    enabled: !!petId,
  });
}

export const materialRolesQuery = {
  queryKey: ["material-roles"],
  queryFn: () => api<MaterialRole[]>("/material-roles"),
};

export type BreedPriceQuote = {
  breed_id: string;
  breed_name: string;
  species: string;
  price_min: number;
  price_max: number | null;
};

export const breedPriceQuotesQuery = queryOptions({
  queryKey: ["breed-price-quotes"],
  queryFn: () => api<BreedPriceQuote[]>("/breed-price-quotes"),
});

export const breedBathProfilesQuery = {
  queryKey: ["breed-bath-profiles"],
  queryFn: () => api<BreedBathProfile[]>("/breed-bath-profiles"),
};

export async function getServiceMaterials(serviceId: string) {
  return api<ServiceMaterial[]>(`/services/${serviceId}/materials`);
}

export async function putServiceMaterials(
  serviceId: string,
  materials: Partial<ServiceMaterial>[],
) {
  return api<ServiceMaterial[]>(`/services/${serviceId}/materials`, {
    method: "PUT",
    body: { materials },
  });
}

export type ServiceCostEstimate = {
  service_id: string;
  breed_id: string;
  has_profile: boolean;
  pet_sex?: string | null;
  price_hint: { price_min?: number; price_max?: number };
  lines: Array<{
    material_role: string;
    display_label: string;
    quantity: number;
    quantity_unit: string;
    unit_cost: number;
    line_cost: number;
    is_accessory?: boolean;
    consumption_mode?: string | null;
    mix_quantity?: number | null;
    dilution_product?: number | null;
    dilution_water?: number | null;
  }>;
  total_cost: number;
  warnings: string[];
};

export async function getServiceCostEstimate(
  serviceId: string,
  breedId: string,
  petSex: "hembra" | "macho" = "hembra",
) {
  const q = new URLSearchParams({ breed_id: breedId, pet_sex: petSex });
  return api<ServiceCostEstimate>(`/services/${serviceId}/cost-estimate?${q}`);
}

export async function previewServiceCostEstimate(
  serviceId: string,
  body: {
    breed_id: string;
    pet_sex?: "hembra" | "macho";
    materials: Partial<ServiceMaterial>[];
    include_antipulgas?: boolean;
  },
) {
  return api<ServiceCostEstimate>(`/services/${serviceId}/cost-estimate`, {
    method: "POST",
    body: {
      breed_id: body.breed_id,
      pet_sex: body.pet_sex ?? "hembra",
      materials: body.materials,
      include_antipulgas: body.include_antipulgas ?? false,
    },
  });
}

export async function upsertBreedBathProfile(breedId: string, body: Partial<BreedBathProfile>) {
  return api<BreedBathProfile>(`/breed-bath-profiles/${breedId}`, {
    method: "PUT",
    body: {
      price_min: body.price_min ?? null,
      price_max: body.price_max ?? null,
      ml_shampoo: body.ml_shampoo ?? 0,
      ml_conditioner: body.ml_conditioner ?? 0,
      panoleta_size: body.panoleta_size ?? null,
      active: body.active ?? undefined,
      name: body.breed_name ?? undefined,
      species: body.species ?? undefined,
    },
  });
}

export async function createBreedWithProfile(
  body: Partial<BreedBathProfile> & { breed_name: string; species?: string },
) {
  return api<BreedBathProfile>("/breed-bath-profiles", {
    method: "POST",
    body: {
      name: body.breed_name,
      species: body.species ?? "perro",
      active: body.active ?? true,
      panoleta_size: body.panoleta_size ?? null,
      price_min: body.price_min ?? null,
      price_max: body.price_max ?? null,
      ml_shampoo: body.ml_shampoo ?? 0,
      ml_conditioner: body.ml_conditioner ?? 0,
    },
  });
}

/** Descarga el template (local FileResponse o redirect a S3 en AWS). */
export function breedsTemplateDownloadUrl() {
  return `${getApiBase()}/templates/razas-banho`;
}

export async function importBreedBathProfiles(file: File) {
  const fd = new FormData();
  fd.append("file", file);
  const token = getToken();
  const res = await fetch(`${getApiBase()}/admin/breed-bath-profiles/import`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    credentials: "include",
    body: fd,
  });
  if (!res.ok) {
    let message = res.statusText;
    try {
      const j = (await res.json()) as { detail?: unknown };
      if (typeof j.detail === "string") message = j.detail;
    } catch {
      /* ignore */
    }
    throw new Error(message);
  }
  return res.json() as Promise<{
    imported: number;
    skipped: { line: string; breed: string; species: string; reason: string }[];
    warnings: string[];
  }>;
}

export async function fetchMaterialEstimatePreview(serviceId: string, petId: string) {
  const q = new URLSearchParams({ service_id: serviceId, pet_id: petId });
  return api<MaterialEstimate>(`/appointments/material-estimate-preview?${q}`);
}

export async function fetchAppointmentMaterialEstimate(appointmentId: string) {
  return api<MaterialEstimate>(`/appointments/${appointmentId}/material-estimate`);
}

export async function saveAppointmentConsumption(
  appointmentId: string,
  lines: {
    material_role: string;
    inventory_item_id: string;
    estimated_qty?: number | null;
    actual_qty?: number | null;
    used: boolean;
    consumption_mode?: string | null;
  }[],
) {
  return api<MaterialEstimate>(`/appointments/${appointmentId}/consumption`, {
    method: "PUT",
    body: { lines },
  });
}

export type CommercialAddon = {
  id: string;
  name: string;
  description?: string | null;
  price?: number | null;
  price_mode: string;
  kind?: string | null;
};

export async function fetchCommercialAddons() {
  return api<CommercialAddon[]>("/commercial-addons");
}

export async function requestCommercialAddon(
  appointmentId: string,
  body: { addon_id: string; address?: string; note?: string; price?: number | null },
) {
  return api<{ id: string; price_status: string; item_name: string; total: number }>(
    `/appointments/${appointmentId}/addons`,
    { method: "POST", body },
  );
}

export async function confirmCommercialAddonPrice(
  appointmentId: string,
  extraId: string,
  price: number,
) {
  return api<{ id: string; total: number; price_status: string }>(
    `/appointments/${appointmentId}/addons/${extraId}`,
    { method: "PATCH", body: { price } },
  );
}

export async function patchAppointmentMaterialSelections(
  appointmentId: string,
  selections: Record<string, boolean>,
) {
  return api<MaterialEstimate>(`/appointments/${appointmentId}/material-selections`, {
    method: "PATCH",
    body: { selections },
  });
}

export async function reorderPets(ordered_ids: string[]) {
  return api<{ ok: boolean }>("/pets/reorder", {
    method: "PUT",
    body: { ordered_ids },
  });
}

export async function reorderOwners(ordered_ids: string[]) {
  return api<{ ok: boolean }>("/owners/reorder", {
    method: "PUT",
    body: { ordered_ids },
  });
}

export async function updateInventoryQuantity(id: string, quantity: number) {
  await api(`/inventory/${id}/quantity`, { method: "PATCH", body: { quantity } });
}

export async function createInventoryItem(body: {
  name: string;
  category?: string | null;
  module?: string | null;
  dispense_mode?: string | null;
  sku?: string | null;
  barcode?: string | null;
  quantity?: number;
  min_stock?: number;
  purchase_price?: number;
  sale_price?: number;
  sale_price_unit?: number;
  margin_pct?: number;
  unit_kind?: string;
  pack_size?: number;
  pack_label?: string | null;
  channel?: string;
  staff_description?: string | null;
  sell_by_shoot?: boolean;
  shoot_markup?: number;
  portion_size?: number | null;
  dilution_enabled?: boolean;
  dilution_product?: number | null;
  dilution_water?: number | null;
  accessory_type?: string | null;
  wear_every_n_uses?: number | null;
  wear_action?: string;
  location_id?: string | null;
}) {
  return api<InventoryItem>("/inventory", { method: "POST", body });
}

export async function patchInventoryItem(
  id: string,
  body: Partial<{
    name: string;
    category: string | null;
    module: string | null;
    dispense_mode: string | null;
    sku: string | null;
    barcode: string | null;
    min_stock: number;
    purchase_price: number;
    sale_price: number;
    sale_price_unit: number;
    margin_pct: number;
    unit_kind: string;
    pack_size: number;
    pack_label: string | null;
    channel: string;
    staff_description: string | null;
    sell_by_shoot: boolean;
    shoot_markup: number;
    portion_size: number | null;
    dilution_enabled: boolean;
    dilution_product: number | null;
    dilution_water: number | null;
    accessory_type: string | null;
    wear_every_n_uses: number | null;
    wear_action: string;
    wear_alert_pending: boolean;
    wear_use_count: number;
  }>,
) {
  return api<InventoryItem>(`/inventory/${id}`, { method: "PATCH", body });
}

export async function deleteInventoryItem(id: string) {
  await api(`/inventory/${id}`, { method: "DELETE" });
}

export async function createInventoryCategory(name: string) {
  return api<InventoryCategory>("/inventory/categories", { method: "POST", body: { name } });
}

export async function createInventoryMove(
  id: string,
  body: {
    delta: number;
    kind: string;
    note?: string;
    expires_at?: string | null;
    location_id?: string | null;
    as_packs?: boolean;
  },
) {
  return api<InventoryMovement>(`/inventory/${id}/movements`, { method: "POST", body });
}

export type InventoryMovementsPage = {
  items: InventoryMovement[];
  total: number;
  limit: number;
  offset: number;
};

export function inventoryMovementsQuery(id: string | null, page = 0, locationId?: string) {
  return queryOptions({
    queryKey: ["inventory", id, "movements", page, locationId ?? ""] as const,
    queryFn: async (): Promise<InventoryMovementsPage> => {
      const q = new URLSearchParams({
        limit: "20",
        offset: String(page * 20),
      });
      if (locationId) q.set("location_id", locationId);
      const data = await api<InventoryMovementsPage | InventoryMovement[]>(
        `/inventory/${id}/movements?${q.toString()}`,
      );
      // Compat: API vieja devolvía array; la nueva pagina { items, total, ... }.
      // Sin esto el panel hace .map sobre un objeto y cae el error boundary.
      if (Array.isArray(data)) {
        return {
          items: data,
          total: data.length,
          limit: data.length || 20,
          offset: page * 20,
        };
      }
      return {
        items: Array.isArray(data?.items) ? data.items : [],
        total: Number(data?.total ?? 0),
        limit: Number(data?.limit ?? 20),
        offset: Number(data?.offset ?? page * 20),
      };
    },
    enabled: !!id,
  });
}

export async function createAppointment(input: {
  pet_id: string;
  service_id: string;
  staff_id?: string | null;
  location_id?: string | null;
  starts_at: string;
  duration_min?: number;
  notes?: string;
  sync_google?: boolean;
  allow_staff_overlap?: boolean;
  material_selections?: Record<string, boolean>;
}) {
  return api<
    Appointment & {
      google?: {
        synced: boolean;
        id?: string;
        htmlLink?: string;
        error?: string;
        attendees?: string[];
      };
      whatsapp_link?: string | null;
      whatsapp_links?: { owner_id?: string; full_name?: string; link: string }[];
      whatsapp_missing?: { owner_id?: string; full_name?: string | null }[];
      owner_email?: string | null;
      owner_emails?: string[];
      email_notifications?: {
        owner_id?: string;
        full_name?: string;
        email?: string | null;
        sent: boolean;
        reason?: string;
      }[];
    }
  >("/appointments", { method: "POST", body: input });
}

export type PetBookedConflict = {
  code: "pet_already_booked";
  message: string;
  appointment: {
    id: string;
    starts_at: string;
    duration_min: number;
    status: string;
    location_id?: string | null;
    location_name?: string | null;
    service_name?: string | null;
    pet_name?: string | null;
  };
};

export function petAlreadyBooked(err: unknown): PetBookedConflict | null {
  if (!(err instanceof ApiError) || err.status !== 409) return null;
  const d = err.detail;
  if (!d || typeof d !== "object") return null;
  const rec = d as { code?: string };
  if (rec.code !== "pet_already_booked") return null;
  return d as PetBookedConflict;
}

export async function requestAppointmentReschedule(id: string, starts_at: string) {
  return api<{ ok: boolean; id: string; status: string; reschedule_count: number }>(
    `/appointments/${id}/reschedule`,
    { method: "POST", body: { starts_at } },
  );
}

export async function listAppointmentReschedules(status = "pending") {
  return api<
    {
      id: string;
      appointment_id: string;
      status: string;
      previous_starts_at: string;
      requested_starts_at: string;
      pet_name?: string | null;
      requested_email?: string | null;
    }[]
  >(`/appointments/reschedules?status=${encodeURIComponent(status)}`);
}

export async function reviewAppointmentReschedule(
  id: string,
  input: { status: "approved" | "rejected"; lock_further?: boolean; review_note?: string },
) {
  return api<{ ok: boolean; status: string; assigned_staff_id?: string | null; locked: boolean }>(
    `/appointments/reschedules/${id}/review`,
    { method: "POST", body: input },
  );
}

export async function seedMonthAgenda() {
  return api<{ ok: boolean; appointments?: number; staff?: number; from?: string; to?: string }>(
    "/dev/seed-month-agenda",
    { method: "POST", body: {} },
  );
}

export async function googleIntegrationStatus() {
  return api<{
    client_secret: boolean;
    authorized: boolean;
    token_file?: boolean;
    spa_email?: string;
    calendar_id?: string;
    error?: string;
  }>("/integrations/google/status");
}

export async function startGoogleCalendarConnect() {
  return api<{ url: string }>("/auth/google/start", { method: "POST" });
}

export type Promotion = {
  id: string;
  name: string;
  description?: string | null;
  kind: string;
  requires_code: boolean;
  code: string | null;
  status: string;
  discount_type: string;
  discount_value: number;
  starts_at?: string | null;
  ends_at?: string | null;
  max_uses?: number | null;
  max_uses_per_customer?: number | null;
  usage_count?: number;
  audience?: string;
  min_pets?: number;
  min_purchase?: number;
  service_ids?: string[];
  breed_ids?: string[];
  weekdays?: number[];
  customer_ids?: string[];
};

export type PromoValidate = {
  valid: boolean;
  reason?: string | null;
  message?: string;
  promotion_id?: string | null;
  loyalty_reward_id?: string | null;
  discount_type?: string;
  discount_value?: number;
  discount_amount?: number;
  code?: string | null;
  name?: string;
  applies_to?: string | null;
};

export const promotionsQuery = queryOptions({
  queryKey: ["promotions"],
  queryFn: () => api<Promotion[]>("/promotions"),
});

export const couponsQuery = queryOptions({
  queryKey: ["promotions", "coupons"],
  queryFn: () => api<Promotion[]>("/promotions?coupons_only=true"),
});

export const promotionsSummaryQuery = queryOptions({
  queryKey: ["promotions-summary"],
  queryFn: () =>
    api<{
      active: number;
      upcoming: number;
      expired: number;
      coupons: number;
      coupon_uses: number;
      discount_total: number;
      top_promotion: { name: string; code: string | null; uses: number } | null;
      loyalty: Record<string, number>;
    }>("/promotions/summary"),
});

export const promotionUsageQuery = queryOptions({
  queryKey: ["promotions-usage"],
  queryFn: () => api<Record<string, unknown>[]>("/promotions/usage"),
});

export const loyaltyProgramQuery = queryOptions({
  queryKey: ["loyalty-program"],
  queryFn: () =>
    api<{
      program: { id: string; name: string; active: boolean } | null;
      tiers: Record<string, unknown>[];
      rules: Record<string, unknown>[];
      rewards: Record<string, unknown>[];
    }>("/loyalty/program"),
});

export type LoyaltyCatalogTier = {
  name: string;
  sort_order: number;
  min_visits: number;
  min_months: number;
  free_service_qty: number;
  free_service_valid_days: number | null;
  store_discount_percent: number;
  store_discount_uses: number;
  store_discount_valid_days: number | null;
};

export const loyaltyCatalogQuery = queryOptions({
  queryKey: ["loyalty-catalog"],
  queryFn: () =>
    api<{
      program: { id: string; name: string; active: boolean } | null;
      tiers: LoyaltyCatalogTier[];
    }>("/loyalty/catalog"),
});

export type LoyaltyCustomer = {
  months: number;
  visits: number;
  services: number;
  spend: number;
  tier: { name: string } | null;
  next_tier: { name: string; min_visits: number } | null;
  progress_percent: number;
  visits_remaining: number;
  available: { id: string; label: string; expires_at?: string | null }[];
};

export async function getLoyaltyCustomer(customerId: string) {
  return api<LoyaltyCustomer>(`/loyalty/customers/${customerId}`);
}

export async function getLoyaltyMe() {
  return api<LoyaltyCustomer>("/loyalty/me");
}

export async function patchLoyaltyTier(id: string, input: Record<string, unknown>) {
  return api(`/loyalty/tiers/${id}`, { method: "PATCH", body: input });
}

export async function createLoyaltyTier(input: {
  name: string;
  sort_order?: number;
  min_visits?: number;
  min_months?: number;
  discount_type?: string;
  discount_value?: number;
  applies_to?: string;
  free_service_qty?: number;
  store_discount_percent?: number;
  free_service_valid_days?: number | null;
  store_discount_uses?: number;
  store_discount_valid_days?: number | null;
}) {
  return api("/loyalty/tiers", { method: "POST", body: input });
}

export async function patchLoyaltyRule(id: string, input: Record<string, unknown>) {
  return api(`/loyalty/rules/${id}`, { method: "PATCH", body: input });
}

export async function createLoyaltyRule(input: {
  name: string;
  min_months?: number;
  min_visits?: number;
  cycle_months?: number;
  reward_kind?: string;
  reward_value?: number;
  reward_service_id?: string | null;
  reward_valid_days?: number;
  uses_per_cycle?: number;
}) {
  return api("/loyalty/rules", { method: "POST", body: input });
}

export async function issueLoyaltyReward(input: {
  customer_id: string;
  label: string;
  discount_type: string;
  discount_value: number;
  free_service_id?: string | null;
  valid_days?: number;
  applies_to?: "services" | "store" | "both";
}) {
  return api("/loyalty/rewards", { method: "POST", body: input });
}

export async function patchLoyaltyReward(id: string, status: "cancelled" | "expired") {
  return api(`/loyalty/rewards/${id}`, { method: "PATCH", body: { status } });
}

export async function validatePromotion(input: {
  code?: string;
  loyalty_reward_id?: string;
  promotion_id?: string;
  customer_id?: string | null;
  pet_id?: string | null;
  appointment_id?: string | null;
  service_ids?: string[];
  service_amounts?: Record<string, number>;
  store_subtotal?: number;
  subtotal: number;
}) {
  return api<PromoValidate>("/promotions/validate", { method: "POST", body: input });
}

export async function createPromotion(
  input: Partial<Promotion> & { name: string; discount_type: string },
) {
  return api<Promotion>("/promotions", { method: "POST", body: input });
}

export async function getPromotion(id: string) {
  return api<Promotion>(`/promotions/${id}`);
}

export async function patchPromotion(id: string, input: Partial<Promotion>) {
  return api<Promotion>(`/promotions/${id}`, { method: "PATCH", body: input });
}

export async function fetchPromoNotify() {
  return api<{
    templates: EmailTemplate[];
    settings: { event_key: string; template_key: string; enabled: boolean; days_before: number }[];
    log: Record<string, unknown>[];
    variables: string[];
  }>("/promotions/notify/templates");
}

export async function runPromoNotifyDue() {
  return api<{
    ok: boolean;
    customers_synced?: number;
    birthday_pet?: number;
    birthday_owner?: number;
  }>("/promotions/notify-due", { method: "POST", body: {} });
}

/* —— Finanzas / Reportes —— */

export type ServiceMarginLine = {
  appointment_id: string;
  closed_at: string | null;
  starts_at: string | null;
  service_id: string | null;
  service_name: string;
  pet_name: string | null;
  staff_id: string | null;
  staff_name: string | null;
  revenue: number;
  materials_cost: number;
  labor_cost: number;
  staff_commission_pct?: number | null;
  variable_cost: number;
  contribution_margin: number;
  margin_pct: number | null;
  has_materials_snapshot: boolean;
  extras_revenue?: number;
  extras_cost?: number;
  extras_margin?: number;
};

export type ServiceMarginsResponse = {
  date_from: string;
  date_to: string;
  summary: {
    appointments: number;
    revenue: number;
    materials_cost: number;
    labor_cost: number;
    variable_cost: number;
    contribution_margin: number;
    margin_pct: number | null;
    missing_materials_snapshot: number;
    extras_revenue?: number;
    extras_cost?: number;
    extras_margin?: number;
  };
  by_service: {
    service_id: string | null;
    service_name: string;
    count: number;
    revenue: number;
    materials_cost: number;
    labor_cost: number;
    contribution_margin: number;
  }[];
  lines: ServiceMarginLine[];
};

export type FixedCostEntry = {
  id: string;
  year_month: string;
  category: string;
  label: string;
  amount: number;
  notes?: string | null;
  template_id?: string | null;
  location_id?: string | null;
};

export type FixedCostTemplate = {
  id: string;
  category: string;
  label: string;
  default_amount: number;
  active: boolean;
  sort_order: number;
};

export type FinanceMonthClose = {
  year_month: string;
  closed_at: string | null;
  closed_by?: string | null;
  closed_by_email?: string | null;
  payment_methods_snapshot?: unknown[];
  finance_snapshot?: Record<string, unknown>;
  notes?: string | null;
};

export type MonthFinanceModuleBlock = {
  revenue: number;
  cost: number;
  fees: number;
  subtotal: number;
  note?: string | null;
};

export type MonthFinanceSummary = {
  year_month: string;
  location_id?: string | null;
  module?: string | null;
  modules_filter?: string[] | null;
  modules_enabled?: string[];
  modules?: Record<string, MonthFinanceModuleBlock>;
  series?: {
    hotel_by_day?: { day: string; total: number }[];
    veterinary_by_day?: { day: string; total: number }[];
  };
  closed?: boolean;
  close?: FinanceMonthClose | null;
  service_margins: ServiceMarginsResponse["summary"];
  sales: {
    cita: number;
    mostrador: number;
    hotel?: number;
    mostrador_cost?: number;
    mostrador_margin?: number;
    total: number;
  };
  veterinary_charges?: { cobradas: number };
  fixed_costs: {
    total: number;
    entries: FixedCostEntry[];
    scope?: string;
    included_in_operating?: boolean;
  };
  operating_result: number;
  payment_commissions?: {
    total: number;
    client_surcharge_total?: number;
    channel_margin?: number;
    by_method: {
      code: string;
      label: string;
      source?: string;
      sales_count: number;
      charged: number;
      commission: number;
      client_surcharge?: number;
      channel_margin?: number;
    }[];
  };
  indicators: {
    proration_fixed_per_appointment: number | null;
    breakeven_appointments: number | null;
    avg_contribution_margin: number;
    note: string;
  };
  cost_breakdown?: {
    insumos: number;
    profesionales: number;
    adicionales_cost: number;
    fijos: number;
    medios?: number;
    canales_cargo_cliente?: number;
    canales_margen?: number;
  };
};

export type AppointmentCostDetail = {
  appointment_id: string;
  status: string;
  closed_at: string | null;
  starts_at: string | null;
  service_id: string | null;
  service_name: string;
  pet_name: string | null;
  staff_id: string | null;
  staff_name: string | null;
  staff_commission_pct?: number | null;
  pay_term_id?: string | null;
  revenue: number;
  materials_cost: number;
  labor_cost: number;
  variable_cost: number;
  contribution_margin: number;
  margin_pct: number | null;
  materials: {
    material_role: string;
    label: string;
    inventory_item_id: string | null;
    inventory_item_name: string | null;
    quantity: number;
    quantity_unit: string;
    unit_cost: number;
    line_cost: number;
  }[];
  groomer: {
    staff_name: string | null;
    labor_cost: number;
    note: string;
  };
  extras?: {
    label: string;
    quantity: number;
    unit_price: number;
    revenue: number;
    cost: number;
    margin: number;
  }[];
  extras_revenue?: number;
  extras_cost?: number;
  extras_margin?: number;
};

export function financeLocationParam(locationId?: string | null): string | undefined {
  const v = (locationId || "").trim();
  if (!v || v === "todas") return undefined;
  return v;
}

export function serviceMarginsQuery(dateFrom: string, dateTo: string, locationId?: string | null) {
  const loc = financeLocationParam(locationId);
  return queryOptions({
    queryKey: ["finance-service-margins", dateFrom, dateTo, loc || "todas"],
    queryFn: () => {
      const q = new URLSearchParams({ date_from: dateFrom, date_to: dateTo });
      if (loc) q.set("location_id", loc);
      return api<ServiceMarginsResponse>(`/finance/service-margins?${q}`);
    },
  });
}

export function appointmentCostDetailQuery(appointmentId: string | null) {
  return queryOptions({
    queryKey: ["finance-appointment-cost", appointmentId],
    queryFn: () =>
      api<AppointmentCostDetail>(
        `/finance/appointments/${encodeURIComponent(appointmentId!)}/cost-detail`,
      ),
    enabled: !!appointmentId,
  });
}

export function monthFinanceQuery(
  yearMonth: string,
  locationId?: string | null,
  modulesCsv?: string | null,
) {
  const loc = financeLocationParam(locationId);
  const mods = (modulesCsv || "").trim() || "";
  return queryOptions({
    queryKey: ["finance-month", yearMonth, loc || "todas", mods || "all"],
    queryFn: () => {
      const q = new URLSearchParams();
      if (loc) q.set("location_id", loc);
      if (mods) q.set("modules", mods);
      const qs = q.toString();
      return api<MonthFinanceSummary>(`/finance/month/${yearMonth}${qs ? `?${qs}` : ""}`);
    },
  });
}

export function monthClosesQuery() {
  return queryOptions({
    queryKey: ["finance-month-closes"],
    queryFn: () => api<{ items: FinanceMonthClose[] }>("/finance/month-closes"),
  });
}

export function monthCloseStatusQuery(yearMonth: string) {
  return queryOptions({
    queryKey: ["finance-month-close-status", yearMonth],
    queryFn: () =>
      api<{ year_month: string; closed: boolean; close: FinanceMonthClose | null }>(
        `/finance/month/${encodeURIComponent(yearMonth)}/close-status`,
      ),
  });
}

export async function closeFinanceMonth(
  yearMonth: string,
  body?: { notes?: string | null; location_id?: string | null },
) {
  return api<FinanceMonthClose>(`/finance/month/${encodeURIComponent(yearMonth)}/close`, {
    method: "POST",
    body: body ?? {},
  });
}

export async function downloadMonthFinancePdf(
  yearMonth: string,
  locationId?: string | null,
  mode: "view" | "download" = "download",
  modulesCsv?: string | null,
) {
  const loc = financeLocationParam(locationId);
  const q = new URLSearchParams();
  if (loc) q.set("location_id", loc);
  const mods = (modulesCsv || "").trim();
  if (mods) q.set("modules", mods);
  const qs = q.toString();
  const { blob, filename } = await fetchAuthPdf(
    `/finance/month/${encodeURIComponent(yearMonth)}/pdf${qs ? `?${qs}` : ""}`,
  );
  return openPdfBlob(blob, filename || `informe-financiero-${yearMonth}.pdf`, mode);
}

export function fixedCostsQuery(yearMonth: string) {
  return queryOptions({
    queryKey: ["finance-fixed-costs", yearMonth],
    queryFn: () =>
      api<FixedCostEntry[]>(
        `/finance/fixed-costs?year_month=${encodeURIComponent(yearMonth)}&seed=false`,
      ),
  });
}

export function fixedCostTemplatesQuery() {
  return queryOptions({
    queryKey: ["finance-fixed-cost-templates"],
    queryFn: () => api<FixedCostTemplate[]>("/finance/fixed-cost-templates"),
  });
}

export async function createFixedCostEntry(
  body: Omit<FixedCostEntry, "id" | "template_id"> & { notes?: string | null },
) {
  return api<FixedCostEntry>("/finance/fixed-costs", { method: "POST", body });
}

export async function updateFixedCostEntry(
  id: string,
  body: Omit<FixedCostEntry, "id" | "template_id"> & { notes?: string | null },
) {
  return api<FixedCostEntry>(`/finance/fixed-costs/${id}`, { method: "PUT", body });
}

export async function deleteFixedCostEntry(id: string) {
  return api<void>(`/finance/fixed-costs/${id}`, { method: "DELETE" });
}

export async function updateFixedCostTemplate(
  id: string,
  body: {
    category: string;
    label: string;
    default_amount: number;
    active: boolean;
    sort_order: number;
  },
) {
  return api<FixedCostTemplate>(`/finance/fixed-cost-templates/${id}`, {
    method: "PUT",
    body,
  });
}
