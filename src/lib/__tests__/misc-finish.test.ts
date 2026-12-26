import { describe, expect, it } from "vitest";
import { appointmentStatusMeta, normalizeStatus, statusMeta } from "../format";
import { MISC_CATALOG, miscCatalogByCategory } from "../misc-catalog";

describe("statusMeta", () => {
  it("does not map enproceso to Pendiente", () => {
    expect(statusMeta("enproceso").label).toBe("En proceso");
    expect(statusMeta("enproceso").label).toBe("En proceso");
    expect(statusMeta("pendiente").label).toBe("Agendado");
    expect(statusMeta("pendiente").hint.length).toBeGreaterThan(10);
  });

  it("normalizeStatus canonicalizes aliases", () => {
    expect(normalizeStatus("enproceso")).toBe("enproceso");
    expect(normalizeStatus("en_proceso")).toBe("enproceso");
    expect(normalizeStatus("finalizada")).toBe("finalizada");
  });

  it("finalizada without paid_at is por cobrar; with paid_at is pagado", () => {
    expect(appointmentStatusMeta("finalizada").label).toBe("Cerrado · por cobrar");
    expect(appointmentStatusMeta("finalizada", null).label).toBe("Cerrado · por cobrar");
    expect(appointmentStatusMeta("finalizada", "2026-12-09T15:00:00Z").label).toBe(
      "Cerrado · pagado",
    );
  });
});

describe("misc catalog", () => {
  it("includes BARF pollo and carne 100–500g", () => {
    const barf = MISC_CATALOG.filter((i) => i.category === "BARF Kirajiro");
    expect(barf).toHaveLength(10);
    expect(barf.some((i) => i.name.includes("Pollo 100g"))).toBe(true);
    expect(barf.some((i) => i.name.includes("Carne 500g"))).toBe(true);
  });

  it("groups by category", () => {
    const groups = miscCatalogByCategory();
    expect(groups.map((g) => g.category)).toContain("BARF Kirajiro");
    expect(groups.map((g) => g.category)).toContain("Accesorios");
  });
});
