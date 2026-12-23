/** Filtro de módulos en Reportes (sede × módulo / combinaciones). */

export const REPORT_MODULE_ORDER = ["spa", "veterinary", "hotel"] as const;
export type ReportModuleKey = (typeof REPORT_MODULE_ORDER)[number];

export const REPORT_MODULE_LABEL: Record<ReportModuleKey, string> = {
  spa: "Spa",
  veterinary: "Veterinaria",
  hotel: "Hotel",
};

export type ModuleBlock = {
  revenue?: number;
  /** IVA cobrado aparte; no es ingreso. Ausente en cierres anteriores al IVA. */
  vat?: number;
  cost?: number;
  fees?: number;
  subtotal?: number;
  note?: string | null;
};

export type MonthFinanceLike = {
  modules?: Record<string, ModuleBlock>;
  modules_enabled?: string[];
  operating_result?: number;
  fixed_costs?: { total?: number; included_in_operating?: boolean };
  sales?: { total?: number; cita?: number; mostrador?: number; hotel?: number };
};

/** Query `modules=` para API (vacío / todos ON → undefined). */
export function modulesQueryParam(selected: string[], enabledAll: string[]): string | undefined {
  const enabled = REPORT_MODULE_ORDER.filter((k) => enabledAll.includes(k));
  const sel = REPORT_MODULE_ORDER.filter((k) => selected.includes(k) && enabled.includes(k));
  if (!sel.length || sel.length === enabled.length) return undefined;
  return sel.join(",");
}

/**
 * Vista filtrada: RO = suma subtotales elegidos;
 * fijos solo si la selección = todos los módulos ON.
 */
export function viewMonthFinance(
  data: MonthFinanceLike | undefined,
  selectedMods: string[],
): {
  modules: Record<string, ModuleBlock>;
  selected: string[];
  revenue: number;
  vat: number;
  operatingResult: number;
  fixedInRo: boolean;
  allSelected: boolean;
} {
  const enabled = REPORT_MODULE_ORDER.filter((k) => data?.modules?.[k]);
  const selected = selectedMods.length
    ? REPORT_MODULE_ORDER.filter((k) => selectedMods.includes(k) && enabled.includes(k))
    : enabled;
  const safeSel = selected.length ? selected : enabled;
  const modules: Record<string, ModuleBlock> = {};
  let revenue = 0;
  let vat = 0;
  let subtotalSum = 0;
  for (const k of safeSel) {
    const b = data?.modules?.[k];
    if (!b) continue;
    modules[k] = b;
    revenue += Number(b.revenue || 0);
    vat += Number(b.vat || 0);
    subtotalSum += Number(b.subtotal || 0);
  }
  const allSelected = safeSel.length === enabled.length && enabled.length > 0;
  const fixedTotal = Number(data?.fixed_costs?.total || 0);
  const fixedInRo = allSelected;
  const operatingResult = fixedInRo ? subtotalSum - fixedTotal : subtotalSum;
  return {
    modules,
    selected: safeSel,
    revenue,
    vat,
    operatingResult,
    fixedInRo,
    allSelected,
  };
}
