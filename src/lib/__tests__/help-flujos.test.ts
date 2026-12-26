import { describe, expect, it } from "vitest";
import {
  HELP_FLUJOS,
  escapeHelpText,
  getHelpFlujo,
  isHelpSlug,
  isSafeHelpHref,
  stripLeadingH1,
} from "../help-flujos";
import { canAccessAyuda, canAccessPath } from "../roles";

describe("help-flujos", () => {
  it("allowlist tiene los 4 flujos del corte 9", () => {
    expect(HELP_FLUJOS.map((f) => f.slug)).toEqual([
      "hotel-ocupacion-checkout",
      "hotel-tarifas-planes",
      "rutas-flota",
      "cliente-mis-servicios",
    ]);
    for (const f of HELP_FLUJOS) {
      expect(f.body.length).toBeGreaterThan(40);
      expect(isHelpSlug(f.slug)).toBe(true);
      expect(getHelpFlujo(f.slug)?.title).toBe(f.title);
    }
  });

  it("rechaza slug fuera de allowlist", () => {
    expect(isHelpSlug("../etc/passwd")).toBe(false);
    expect(isHelpSlug("hotel-ocupacion-checkout.md")).toBe(false);
    expect(getHelpFlujo("nope")).toBeNull();
  });

  it("escapa HTML en texto", () => {
    expect(escapeHelpText(`<script>alert(1)</script>`)).toBe(
      "&lt;script&gt;alert(1)&lt;/script&gt;",
    );
  });

  it("href solo https o /panel", () => {
    expect(isSafeHelpHref("https://dev.spakira.co/panel/hotel")).toBe(true);
    expect(isSafeHelpHref("/panel/ayuda")).toBe(true);
    expect(isSafeHelpHref("http://evil.example")).toBe(false);
    expect(isSafeHelpHref("javascript:alert(1)")).toBe(false);
    expect(isSafeHelpHref("data:text/html,hi")).toBe(false);
    expect(isSafeHelpHref("//evil.example")).toBe(false);
  });

  it("stripLeadingH1 evita título duplicado", () => {
    expect(stripLeadingH1("# Título\n\n## Sección\n")).toBe("## Sección\n");
  });
});

describe("canAccessAyuda", () => {
  it("admin y colaborador sí; cliente no", () => {
    expect(canAccessAyuda("admin")).toBe(true);
    expect(canAccessAyuda("colaborador")).toBe(true);
    expect(canAccessAyuda("cliente")).toBe(false);
    expect(canAccessPath("admin", "/panel/ayuda")).toBe(true);
    expect(canAccessPath("colaborador", "/panel/ayuda/rutas-flota")).toBe(true);
    expect(canAccessPath("cliente", "/panel/ayuda")).toBe(false);
    expect(canAccessPath("cliente", "/panel/ayuda/rutas-flota")).toBe(false);
  });
});
