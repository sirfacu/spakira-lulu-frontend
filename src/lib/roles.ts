/** Roles de aplicación Spa Kira (panel). */

export type AppRole = "admin" | "colaborador" | "cliente";

export type AppUser = {
  id: string;
  email: string;
  role: AppRole | string;
  full_name?: string;
  photo_url?: string;
  modules?: string[];
  modules_custom?: boolean;
  profile_complete?: boolean;
  needs_pet?: boolean;
};

export const PANEL_MODULES = [
  { id: "dashboard", path: "/panel", label: "Dashboard" },
  { id: "agenda", path: "/panel/agenda", label: "Agenda" },
  { id: "ventas", path: "/panel/ventas", label: "Ventas" },
  { id: "inventario", path: "/panel/inventario", label: "Inventario" },
  { id: "mascotas", path: "/panel/mascotas", label: "Mascotas" },
  { id: "propietarios", path: "/panel/propietarios", label: "Usuarios" },
  { id: "personal", path: "/panel/personal", label: "Staff" },
  { id: "precios", path: "/panel/precios", label: "Servicios" },
  { id: "reportes", path: "/panel/reportes", label: "Reportes" },
  { id: "promociones", path: "/panel/promociones", label: "Promociones" },
  { id: "configuracion", path: "/panel/configuracion", label: "Configuración" },
  { id: "permisos", path: "/panel/permisos", label: "Roles y permisos" },
] as const;

const PATH_TO_MODULE: Record<string, string> = Object.fromEntries(
  PANEL_MODULES.map((m) => [m.path, m.id]),
);

/** Fallback si /auth/me aún no trae modules. */
export const ROLE_TABS: Record<AppRole, readonly string[]> = {
  admin: PANEL_MODULES.map((m) => m.path),
  colaborador: [
    "/panel/agenda",
    "/panel/mascotas",
    "/panel/propietarios",
    "/panel/precios",
    "/panel/inventario",
  ],
  cliente: ["/panel/agenda", "/panel/mascotas", "/panel/precios", "/panel/propietarios"],
} as const;

export function normalizeRole(role: string | undefined | null): AppRole {
  if (role === "colaborador") return "colaborador";
  if (role === "cliente") return "cliente";
  if (role === "admin") return "admin";
  return "cliente";
}

export function displayRole(role: string | undefined | null): string {
  const r = normalizeRole(role);
  if (r === "admin") return "Admin";
  if (r === "colaborador") return "Staff";
  return "Usuario";
}

export function pathsForModules(modules: string[] | undefined, role?: string | null): string[] {
  if (modules && modules.length) {
    const allow = new Set(modules);
    const paths = PANEL_MODULES.filter((m) => allow.has(m.id)).map((m) => m.path);
    return sortPanelNavPaths(paths, role);
  }
  return sortPanelNavPaths([...ROLE_TABS[normalizeRole(role)]], role);
}

/** Orden del menú cliente: Servicios y después Mi perfil. */
export function sortPanelNavPaths(
  paths: string[],
  role?: string | null,
): string[] {
  if (normalizeRole(role) !== "cliente") return [...paths];
  const order: readonly string[] = ROLE_TABS.cliente;
  const rank = (path: string) => {
    const i = order.indexOf(path);
    return i === -1 ? 100 + paths.indexOf(path) : i;
  };
  return [...paths].sort((a, b) => rank(a) - rank(b));
}

export function panelNavLabel(path: string, role?: string | null): string {
  const r = normalizeRole(role);
  if (path === "/panel/agenda" && (r === "colaborador" || r === "cliente")) return "Mi agenda";
  if (path === "/panel/mascotas" && r === "cliente") return "Mis mascotas";
  if (path === "/panel/propietarios" && r === "cliente") return "Mi perfil";
  return PANEL_MODULES.find((m) => m.path === path)?.label ?? path;
}

export function homeForRole(role: string | undefined | null, modules?: string[]): string {
  const r = normalizeRole(role);
  const paths = pathsForModules(modules, role);
  const preferred =
    r === "cliente"
      ? ["/panel/precios", "/panel/agenda", "/panel/mascotas"]
      : r === "colaborador"
        ? ["/panel/agenda", "/panel/mascotas", "/panel/precios", "/panel/propietarios"]
        : ["/panel", "/panel/agenda", "/panel/mascotas", "/panel/precios"];
  for (const p of preferred) {
    if (paths.includes(p)) return p;
  }
  return paths[0] || "/panel/agenda";
}

/** Ayuda (corte 9): staff only — no depende de `modules` del usuario. */
export function canAccessAyuda(role: string | undefined | null): boolean {
  const r = normalizeRole(role);
  return r === "admin" || r === "colaborador";
}

export function canAccessPath(
  role: string | undefined | null,
  pathname: string,
  modules?: string[],
): boolean {
  const r = normalizeRole(role);
  if (pathname === "/panel/completar" || pathname.startsWith("/panel/completar/")) {
    return r === "cliente";
  }
  if (pathname === "/panel/ayuda" || pathname.startsWith("/panel/ayuda/")) {
    return canAccessAyuda(role);
  }
  const tabs = pathsForModules(modules, role);
  if (pathname === "/panel" || pathname === "/panel/") {
    return tabs.includes("/panel");
  }
  return tabs.some((tab) => tab !== "/panel" && (pathname === tab || pathname.startsWith(`${tab}/`)));
}

export const VETERINARY_SECTIONS = [
  { id: "consultas", path: "/panel/veterinaria/consultas", label: "Consultas", capabilities: ["vet.write", "vet.exam"] },
  { id: "ordenes", path: "/panel/veterinaria/ordenes", label: "Órdenes", capabilities: ["vet.exam"] },
  {
    id: "hospitalizacion",
    path: "/panel/veterinaria/hospitalizacion",
    label: "Hospitalización",
    capabilities: ["vet.write", "vet.exam", "vet.schedule"],
  },
  { id: "tarifas", path: "/panel/veterinaria/tarifas", label: "Tarifas internación", capabilities: [] },
  {
    id: "plantillas",
    path: "/panel/veterinaria/plantillas",
    label: "Plantillas correo",
    capabilities: [],
  },
  { id: "servicios", path: "/panel/veterinaria/servicios", label: "Servicios", capabilities: [] },
] as const;

export function canFilterVeterinaryAgenda(
  user:
    | {
        role?: string | null;
        veterinary_enabled?: boolean;
        veterinary_capabilities?: string[];
      }
    | null
    | undefined,
) {
  if (!user?.veterinary_enabled) return false;
  const role = normalizeRole(user.role);
  return role === "admin" || role === "colaborador";
}

/** Admin o veterinario: escribe el texto clínico. El especialista solo lee. */
export function canWriteClinicalNotes(
  user:
    | {
        role?: string | null;
        veterinary_capabilities?: string[];
      }
    | null
    | undefined,
) {
  const role = normalizeRole(user?.role);
  if (role === "admin") return true;
  if (role !== "colaborador") return false;
  return (user?.veterinary_capabilities ?? []).includes("vet.write");
}

export function veterinarySections(
  user:
    | {
        role?: string | null;
        veterinary_enabled?: boolean;
        veterinary_capabilities?: string[];
      }
    | null
    | undefined,
) {
  if (!user?.veterinary_enabled) return [];
  const role = normalizeRole(user.role);
  if (role === "cliente") return [];
  const caps = new Set(user.veterinary_capabilities ?? []);
  return VETERINARY_SECTIONS.filter((section) => {
    if (role === "admin") return true;
    return section.capabilities.some((capability) => caps.has(capability));
  });
}

/** Hotel/colegio: admin con flag, o colaborador con hotel.operate. */
export function canAccessHotel(
  user:
    | {
        role?: string | null;
        hotel_enabled?: boolean;
        hotel_capabilities?: string[];
      }
    | null
    | undefined,
): boolean {
  if (!user?.hotel_enabled) return false;
  const role = normalizeRole(user.role);
  if (role === "admin") return true;
  if (role !== "colaborador") return false;
  return (user.hotel_capabilities ?? []).includes("hotel.operate");
}

/** Submenú Hotel: Ocupación + Configuración (Habitaciones / Tarifas / Plantillas). */
export const HOTEL_SECTIONS = [
  {
    id: "ocupacion",
    path: "/panel/hotel",
    label: "Ocupación",
    capabilities: ["hotel.operate"] as const,
  },
  {
    id: "recepcion",
    path: "/panel/hotel/recepcion",
    label: "Recepción",
    capabilities: ["hotel.operate"] as const,
  },
  {
    id: "habitaciones",
    path: "/panel/hotel/configuracion/habitaciones",
    label: "Habitaciones",
    capabilities: ["hotel.operate"] as const,
    adminOnly: true,
    group: "config" as const,
  },
  {
    id: "tarifas",
    path: "/panel/hotel/configuracion/tarifas",
    label: "Tarifas",
    capabilities: ["hotel.operate"] as const,
    adminOnly: true,
    group: "config" as const,
  },
  {
    id: "plantillas",
    path: "/panel/hotel/configuracion/plantillas",
    label: "Plantillas",
    capabilities: ["hotel.operate"] as const,
    adminOnly: true,
    group: "config" as const,
  },
] as const;

export function hotelSections(
  user:
    | {
        role?: string | null;
        hotel_enabled?: boolean;
        hotel_capabilities?: string[];
      }
    | null
    | undefined,
) {
  if (!canAccessHotel(user)) return [];
  const role = normalizeRole(user?.role);
  if (role === "cliente") return [];
  const caps = new Set(user?.hotel_capabilities ?? []);
  return HOTEL_SECTIONS.filter((section) => {
    if ("adminOnly" in section && section.adminOnly && role !== "admin") return false;
    if (role === "admin") return true;
    return section.capabilities.some((capability) => caps.has(capability));
  });
}

/** Menú de primer nivel «Rutas» (ODD logistica-rutas-mvp, UI opción A). No vive bajo Hotel. */
export const RUTAS_PATH = "/panel/rutas";

/** Hoy solo el módulo Hotel alimenta Rutas (colegio). Domicilio spa se suma después. */
export function canAccessRutas(
  user:
    | {
        role?: string | null;
        hotel_enabled?: boolean;
        hotel_capabilities?: string[];
      }
    | null
    | undefined,
): boolean {
  return canAccessHotel(user);
}

// --- Staff Corte 2: sidebar por persona (mock A) ---------------------------------
// "Persona" NO es un rol de BD: se deriva de role + caps (vet.* / hotel.operate) + flags
// de módulo. Recortar el menú por persona es orden visual; el control real sigue siendo
// `canAccessPath` (módulos) y la authz del API (Corte 1). Corte 3: presets en /panel/permisos.

export type StaffNavUser = {
  role?: string | null;
  modules?: string[];
  modules_custom?: boolean;
  veterinary_enabled?: boolean;
  veterinary_capabilities?: string[];
  hotel_enabled?: boolean;
  hotel_capabilities?: string[];
};

export type StaffPersona = "cliente" | "admin" | "spa" | "hotel" | "vet" | "multi";

/** Mensaje único cuando una guía de ruta o una pantalla niega el acceso. */
export const ACCESS_DENIED_MESSAGE = "No pudimos abrir esa página. Revisa el enlace o usa el menú.";

function hasVetCapability(user: StaffNavUser | null | undefined): boolean {
  return (user?.veterinary_capabilities ?? []).some((c) => c.startsWith("vet."));
}

function hasHotelCapability(user: StaffNavUser | null | undefined): boolean {
  return (user?.hotel_capabilities ?? []).includes("hotel.operate");
}

export function staffPersona(user: StaffNavUser | null | undefined): StaffPersona {
  const role = normalizeRole(user?.role);
  if (role === "cliente") return "cliente";
  if (role === "admin") return "admin";
  const vet = Boolean(user?.veterinary_enabled) && hasVetCapability(user);
  const hotel = Boolean(user?.hotel_enabled) && hasHotelCapability(user);
  if (vet && hotel) return "multi";
  if (vet) return "vet";
  if (hotel) return "hotel";
  return "spa";
}

/** Ítems "núcleo" del panel spa que conserva cada persona de oficio (mock A). */
const PERSONA_CORE_PATHS: Partial<Record<StaffPersona, readonly string[]>> = {
  hotel: ["/panel/mascotas", "/panel/propietarios"],
  vet: ["/panel/agenda", "/panel/mascotas"],
};

/**
 * Entrada de menú visible: módulo permitido (`canAccessPath`) y, para personas de oficio
 * sin override del admin (`modules_custom`), solo su núcleo. Spa/admin/multi/cliente: sin recorte.
 */
export function isPanelNavVisible(user: StaffNavUser | null | undefined, path: string): boolean {
  if (!canAccessPath(user?.role, path, user?.modules)) return false;
  if (user?.modules_custom) return true;
  const core = PERSONA_CORE_PATHS[staffPersona(user)];
  return core ? core.includes(path) : true;
}

/** Persona de oficio: su bloque (Veterinaria u Hotel) va arriba, antes del núcleo. */
export function prioritizeModuleBlocks<T extends { id: string }>(
  user: StaffNavUser | null | undefined,
  blocks: readonly T[],
): T[] {
  const persona = staffPersona(user);
  const own = persona === "vet" ? "veterinaria" : persona === "hotel" ? "hotel" : null;
  if (!own) return [...blocks];
  return [...blocks.filter((b) => b.id === own), ...blocks.filter((b) => b.id !== own)];
}

/** Landing por persona. `homeForRole` queda como fallback sin caps (login, tests viejos). */
export function homeForUser(user: StaffNavUser | null | undefined): string {
  const role = normalizeRole(user?.role);
  const base = homeForRole(role, user?.modules);
  if (role !== "colaborador") return base;
  const persona = staffPersona(user);
  const vetHome = veterinarySections(user)[0]?.path;
  const hotelHome = hotelSections(user)[0]?.path;
  if (persona === "vet" && vetHome) return vetHome;
  if (persona === "hotel" && hotelHome) return hotelHome;
  // Sin agenda/módulos spa asignados: no mandar a una ruta que la guía va a rebotar.
  if (!canAccessPath(role, base, user?.modules)) return vetHome ?? hotelHome ?? base;
  return base;
}

/** Chips de inventario que la persona puede operar (alineado con `allowed_inventory_modules`). */
export function inventoryModulesForUser(
  user: StaffNavUser | null | undefined,
): ("spa" | "veterinary" | "hotel")[] {
  const role = normalizeRole(user?.role);
  if (role === "cliente") return [];
  const out: ("spa" | "veterinary" | "hotel")[] = ["spa"];
  const isAdmin = role === "admin";
  if (user?.veterinary_enabled && (isAdmin || hasVetCapability(user))) out.push("veterinary");
  if (user?.hotel_enabled && (isAdmin || hasHotelCapability(user))) out.push("hotel");
  return out;
}

export function moduleIdForPath(pathname: string): string | undefined {
  if (pathname === "/panel" || pathname === "/panel/") return "dashboard";
  const hit = PANEL_MODULES.find(
    (m) => m.path !== "/panel" && (pathname === m.path || pathname.startsWith(`${m.path}/`)),
  );
  return hit?.id ?? PATH_TO_MODULE[pathname];
}

/** Permisos de acción (UI + contrato con backend). */
export function permissionsFor(role: string | undefined | null) {
  const r = normalizeRole(role);
  const isAdmin = r === "admin";
  const isCliente = r === "cliente";
  const isStaff = r === "admin" || r === "colaborador";
  return {
    role: r,
    isAdmin,
    isColaborador: r === "colaborador",
    isCliente,
    isStaff,
    canManageAgenda: true,
    canManagePets: true,
    canReorderPets: isStaff,
    canPickOwners: isStaff,
    canFinishAppointments: isStaff,
    canChangeAppointmentStatus: isStaff,
    canEditFinalizedAppointment: false,
    canSeeWhatsAppLinks: isStaff,
    canConnectGoogle: isAdmin,
    canManagePrices: isAdmin,
    canViewPrices: true,
    canViewSalesAnalytics: isAdmin,
    canRegisterSales: isAdmin || r === "colaborador",
    maskOwnerPii: r === "colaborador",
    canAssociatePets: isStaff,
    canDeleteOwners: isStaff,
    canSeeServiceProgress: isStaff,
    canEditAppointmentNotes: isCliente,
  };
}

export const APPOINTMENT_STATUSES = ["pendiente", "enproceso", "finalizada", "cancelada"] as const;

/** Filtro de la grilla: cancelada no se lista en Agenda. */
export const AGENDA_FILTER_STATUSES = ["pendiente", "enproceso", "finalizada"] as const;

export function isVisibleOnAgenda(status: string | undefined | null): boolean {
  return _normApptStatus(status) !== "cancelada";
}

function _normApptStatus(value: string | undefined | null): string {
  return (value || "").replace(/\s|_/g, "").toLowerCase();
}

/** Staff: solo hacia adelante. Finalizar se elige en el dropdown para abrir el cierre. */
export function editableAppointmentStatuses(
  role: string | undefined | null,
  currentStatus: string | undefined | null,
): string[] {
  const p = permissionsFor(role);
  const current = _normApptStatus(currentStatus);
  if (current === "finalizada" || current === "cancelada") {
    return current ? [current] : [];
  }
  if (!p.canChangeAppointmentStatus) return [];
  if (current === "pendiente") {
    return ["pendiente", "enproceso", "cancelada"];
  }
  if (current === "enproceso") {
    const next = ["enproceso", "finalizada"];
    if (p.isAdmin) next.push("cancelada");
    return next;
  }
  return current ? [current] : [];
}

export function canCancelAppointment(
  role: string | undefined | null,
  currentStatus: string | undefined | null,
): boolean {
  const current = _normApptStatus(currentStatus);
  if (current === "pendiente") return true;
  const p = permissionsFor(role);
  return p.isAdmin && current === "enproceso";
}

export function isActiveSale(status: string | undefined | null): boolean {
  return (status || "activa") !== "anulada";
}

export function maskEndingDigits(value: string | null | undefined, visible = 4): string {
  if (!value) return "—";
  const digits = value.replace(/\D/g, "");
  if (!digits) return "••••";
  const tail = digits.slice(-Math.min(visible, digits.length));
  return `•••• ${tail}`;
}

export function maskEmail(value: string | null | undefined): string {
  if (!value) return "—";
  const [user, domain] = value.split("@");
  if (!domain) return "••••";
  const head = user.slice(0, 1) || "•";
  return `${head}••••@${domain}`;
}

export function maskAddress(value: string | null | undefined): string {
  if (!value) return "—";
  if (value.length <= 8) return "••••";
  return `${value.slice(0, 4)}••••${value.slice(-3)}`;
}
