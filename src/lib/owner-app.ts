/** Vista del dueño como app: destinos de la barra inferior y lo próximo de cada mascota. */
import { OWNER_TIMELINE_PATH, showOwnerTimelineNav, type TimelineItem } from "@/lib/owner-timeline";
import { OWNER_HOME_PATH, canAccessPath, normalizeRole } from "@/lib/roles";

export type OwnerTabId = "inicio" | "mascotas" | "agendar" | "servicios" | "perfil";

export type OwnerTab = {
  id: OwnerTabId;
  label: string;
  to:
    | typeof OWNER_HOME_PATH
    | typeof OWNER_TIMELINE_PATH
    | "/panel/mascotas"
    | "/panel/precios"
    | "/panel/agenda"
    | "/panel/propietarios";
};

type OwnerAppUser =
  | {
      role?: string | null;
      modules?: string[];
      profile_complete?: boolean;
      needs_pet?: boolean;
      hotel_enabled?: boolean;
      veterinary_enabled?: boolean;
    }
  | null
  | undefined;

/** Dueño con el alta terminada. Durante el alta se conserva el menú de siempre. */
export function isOwnerApp(user: OwnerAppUser): boolean {
  if (!user || normalizeRole(user.role) !== "cliente") return false;
  return user.profile_complete !== false && !user.needs_pet;
}

export function ownerTabs(user: OwnerAppUser): OwnerTab[] {
  if (!user || !isOwnerApp(user)) return [];
  const timeline = showOwnerTimelineNav(user);
  const tabs: OwnerTab[] = [
    { id: "inicio", label: "Inicio", to: OWNER_HOME_PATH },
    { id: "mascotas", label: "Mascotas", to: "/panel/mascotas" },
    { id: "agendar", label: "Agendar", to: "/panel/precios" },
    timeline
      ? { id: "servicios", label: "Servicios", to: OWNER_TIMELINE_PATH }
      : { id: "servicios", label: "Mi agenda", to: "/panel/agenda" },
    { id: "perfil", label: "Perfil", to: "/panel/propietarios" },
  ];
  return tabs.filter(
    (tab) => tab.to === OWNER_TIMELINE_PATH || canAccessPath(user.role, tab.to, user.modules),
  );
}

export function activeOwnerTab(pathname: string, user: OwnerAppUser): OwnerTabId | null {
  const hit = ownerTabs(user).find(
    (tab) => pathname === tab.to || pathname.startsWith(`${tab.to}/`),
  );
  if (hit) return hit.id;
  // Con «Mis servicios», la agenda es el paso siguiente de elegir un servicio.
  return pathname === "/panel/agenda" && isOwnerApp(user) ? "agendar" : null;
}

const DONE_LABELS = new Set(["Finalizada", "Terminada", "Dada de alta"]);

/** Lo que viene para una mascota, en orden. Se compara por id: dos pueden llamarse igual. */
export function upcomingForPet(
  items: TimelineItem[],
  petId: string,
  today: string,
): TimelineItem[] {
  return items.filter(
    (i) => i.petId === petId && i.endsOn >= today && !DONE_LABELS.has(i.statusLabel),
  );
}
