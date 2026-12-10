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

export function canAccessPath(
  role: string | undefined | null,
  pathname: string,
  modules?: string[],
): boolean {
  const r = normalizeRole(role);
  if (pathname === "/panel/completar" || pathname.startsWith("/panel/completar/")) {
    return r === "cliente";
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
