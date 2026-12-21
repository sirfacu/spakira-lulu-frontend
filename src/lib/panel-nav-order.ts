/**
 * Orden del menú lateral del panel (Configuración → Inicio).
 * Debe coincidir con `spakira-lulu-backend/app/panel_nav.py`.
 */

/** Orden por defecto: Veterinaria tras Inventario y Hotel al final (menú histórico). */
export const PANEL_NAV_IDS = [
  "dashboard",
  "agenda",
  "ventas",
  "inventario",
  "veterinaria",
  "mascotas",
  "propietarios",
  "personal",
  "precios",
  "reportes",
  "promociones",
  "configuracion",
  "permisos",
  "hotel",
  "rutas",
] as const;

export type PanelNavId = (typeof PANEL_NAV_IDS)[number];

/** Etiquetas del bloque de Configuración (vista admin). */
export const PANEL_NAV_LABELS: Record<PanelNavId, string> = {
  dashboard: "Dashboard",
  agenda: "Agenda",
  ventas: "Ventas",
  inventario: "Inventario",
  veterinaria: "Veterinaria",
  mascotas: "Mascotas",
  propietarios: "Usuarios",
  personal: "Staff",
  precios: "Servicios",
  reportes: "Reportes",
  promociones: "Promociones",
  configuracion: "Configuración",
  permisos: "Roles y permisos",
  hotel: "Hotel",
  rutas: "Rutas",
};

/** Módulos expandibles: se mueven como un solo bloque (los subítems no se reordenan). */
export const PANEL_NAV_MODULE_IDS = ["veterinaria", "hotel"] as const;

export function isPanelNavId(value: string): value is PanelNavId {
  return (PANEL_NAV_IDS as readonly string[]).includes(value);
}

/** Ignora ids desconocidos/duplicados y agrega los faltantes en orden por defecto. */
export function normalizePanelNavOrder(raw?: readonly string[] | null): PanelNavId[] {
  const seen: PanelNavId[] = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    const nid = String(item ?? "")
      .trim()
      .toLowerCase();
    if (isPanelNavId(nid) && !seen.includes(nid)) seen.push(nid);
  }
  for (const nid of PANEL_NAV_IDS) {
    if (!seen.includes(nid)) seen.push(nid);
  }
  return seen;
}

/**
 * Ordena ítems YA filtrados por permisos. Un id fuera de la allowlist queda al final
 * (conserva su orden relativo). No agrega ni quita ítems.
 */
export function applyPanelNavOrder<T extends { id: string }>(
  items: readonly T[],
  raw?: readonly string[] | null,
): T[] {
  const order = normalizePanelNavOrder(raw);
  const rank = (id: string) => {
    const i = order.indexOf(id as PanelNavId);
    return i === -1 ? order.length : i;
  };
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => rank(a.item.id) - rank(b.item.id) || a.index - b.index)
    .map(({ item }) => item);
}
