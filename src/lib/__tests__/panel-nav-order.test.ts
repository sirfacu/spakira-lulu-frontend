import { describe, expect, it } from "vitest";
import { PANEL_MODULES } from "@/lib/roles";
import {
  PANEL_NAV_IDS,
  PANEL_NAV_LABELS,
  applyPanelNavOrder,
  normalizePanelNavOrder,
} from "@/lib/panel-nav-order";

describe("panel-nav-order", () => {
  it("el default es la lista completa", () => {
    expect(normalizePanelNavOrder(null)).toEqual([...PANEL_NAV_IDS]);
    expect(normalizePanelNavOrder([])).toEqual([...PANEL_NAV_IDS]);
  });

  it("incluye cada módulo de PANEL_MODULES más veterinaria, hotel y rutas", () => {
    const ids = new Set<string>(PANEL_NAV_IDS);
    for (const m of PANEL_MODULES) expect(ids.has(m.id)).toBe(true);
    expect(ids.has("veterinaria")).toBe(true);
    expect(ids.has("hotel")).toBe(true);
    expect(ids.has("rutas")).toBe(true);
    expect(PANEL_NAV_IDS.length).toBe(PANEL_MODULES.length + 3);
    for (const id of PANEL_NAV_IDS) expect(PANEL_NAV_LABELS[id]).toBeTruthy();
  });

  it("agrega faltantes en orden por defecto", () => {
    const out = normalizePanelNavOrder(["hotel", "reportes"]);
    expect(out.slice(0, 2)).toEqual(["hotel", "reportes"]);
    expect(out.slice(2)).toEqual(PANEL_NAV_IDS.filter((i) => i !== "hotel" && i !== "reportes"));
  });

  it("ignora desconocidos, duplicados y mayúsculas", () => {
    const out = normalizePanelNavOrder([" Hotel ", "nope", "hotel", "", "VETERINARIA"]);
    expect(out.slice(0, 2)).toEqual(["hotel", "veterinaria"]);
    expect(out).toHaveLength(PANEL_NAV_IDS.length);
    expect(new Set(out).size).toBe(out.length);
  });

  it("applyPanelNavOrder solo reordena lo visible (no agrega ítems)", () => {
    const visible = [{ id: "dashboard" }, { id: "agenda" }, { id: "hotel" }, { id: "reportes" }];
    const out = applyPanelNavOrder(visible, ["hotel", "reportes", "agenda"]);
    expect(out.map((i) => i.id)).toEqual(["hotel", "reportes", "agenda", "dashboard"]);
  });

  it("applyPanelNavOrder sin orden guardado mantiene el menú histórico", () => {
    const visible = [
      { id: "hotel" },
      { id: "veterinaria" },
      { id: "inventario" },
      { id: "dashboard" },
    ];
    expect(applyPanelNavOrder(visible, null).map((i) => i.id)).toEqual([
      "dashboard",
      "inventario",
      "veterinaria",
      "hotel",
    ]);
  });

  it("applyPanelNavOrder deja ids desconocidos al final y estable", () => {
    const visible = [{ id: "x" }, { id: "agenda" }, { id: "y" }];
    expect(applyPanelNavOrder(visible, null).map((i) => i.id)).toEqual(["agenda", "x", "y"]);
  });
});
