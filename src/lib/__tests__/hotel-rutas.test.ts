import { describe, expect, it } from "vitest";
import {
  assignTargetLabel,
  isSafeMapsUrl,
  isValidPlate,
  localIsoDate,
  normalizePlate,
  picoBannerLine,
  picoBlockMessage,
  picoTag,
  routeMetaLine,
  scopeIncludesKind,
  stepPosition,
  tipoLabel,
  vehicleSummary,
} from "../hotel-rutas";

describe("hotel-rutas", () => {
  it("localIsoDate uses local calendar day, zero padded", () => {
    expect(localIsoDate(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
    expect(localIsoDate(new Date(2026, 11, 10, 0, 1))).toBe("2026-12-10");
  });

  it("isSafeMapsUrl only accepts the Maps directions endpoint over https", () => {
    expect(isSafeMapsUrl("https://www.google.com/maps/dir/?api=1&destination=x")).toBe(true);
    expect(isSafeMapsUrl("http://www.google.com/maps/dir/?api=1")).toBe(false);
    expect(isSafeMapsUrl("https://evil.example/maps/dir/?api=1")).toBe(false);
    expect(isSafeMapsUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeMapsUrl(null)).toBe(false);
    expect(isSafeMapsUrl(undefined)).toBe(false);
  });

  it("stepPosition stops at the edges", () => {
    expect(stepPosition(0, 3, "up")).toBeNull();
    expect(stepPosition(1, 3, "up")).toBe(0);
    expect(stepPosition(1, 3, "down")).toBe(2);
    expect(stepPosition(2, 3, "down")).toBeNull();
    expect(stepPosition(0, 1, "down")).toBeNull();
  });

  it("scopeIncludesKind: colegio = pickup/dropoff, domicilio spa = domicilio, todas = todo", () => {
    expect(scopeIncludesKind("colegio", "pickup")).toBe(true);
    expect(scopeIncludesKind("colegio", "dropoff")).toBe(true);
    expect(scopeIncludesKind("colegio", "domicilio")).toBe(false);
    expect(scopeIncludesKind("domicilio_spa", "domicilio")).toBe(true);
    expect(scopeIncludesKind("domicilio_spa", "pickup")).toBe(false);
    expect(scopeIncludesKind("todas", "domicilio")).toBe(true);
    expect(scopeIncludesKind("todas", "pickup")).toBe(true);
  });
});

describe("hotel-rutas · flota", () => {
  const kangoo = {
    marca: "Renault",
    modelo: "Kangoo",
    placa: "ABC123",
    tipo: "publico",
    driver_name: "Luis",
  };

  it("vehicleSummary / tipoLabel", () => {
    expect(vehicleSummary(kangoo)).toBe("Renault Kangoo · ABC123");
    expect(vehicleSummary(null)).toBe("Sin vehículo");
    expect(vehicleSummary({ placa: "ABC123" })).toBe("ABC123");
    expect(tipoLabel("publico")).toBe("público");
    expect(tipoLabel("particular")).toBe("particular");
    expect(tipoLabel(undefined)).toBe("—");
  });

  it("routeMetaLine: conductor · placa · tipo · paradas, sin AM/PM", () => {
    expect(routeMetaLine({ vehicle: kangoo, stops: [1, 2, 3, 4] })).toBe(
      "Luis · ABC123 · público · 4 paradas",
    );
    expect(routeMetaLine({ vehicle: null, stops: [] })).toBe("Sin vehículo · 0 paradas");
    expect(routeMetaLine({ vehicle: null, stops: [1] })).toBe("Sin vehículo · 1 parada");
    expect(routeMetaLine({ vehicle: kangoo, stops: [] })).not.toMatch(/\b(AM|PM)\b/);
  });

  it("assignTargetLabel nombra recorrido + placa del vehículo", () => {
    expect(assignTargetLabel({ name: "Norte Chía", vehicle: kangoo })).toBe("Norte Chía · ABC123");
    expect(assignTargetLabel({ name: "Sur", vehicle: null })).toBe("Sur · sin vehículo");
  });

  it("picoBannerLine: restringido / libre / sin reglas; hoy vs otro día", () => {
    const row = { ciudad: "Chía", weekday: 4, has_rules: true, restricted_digits: [3, 4] };
    expect(picoBannerLine(row, true)).toBe("Chía: hoy restringe placas terminadas en 3 y 4.");
    expect(picoBannerLine(row, false)).toBe(
      "Chía: el jueves restringe placas terminadas en 3 y 4.",
    );
    expect(picoBannerLine({ ...row, weekday: 6, restricted_digits: [] }, false)).toBe(
      "Chía: el sábado no hay restricción.",
    );
    expect(picoBannerLine({ ...row, has_rules: false, restricted_digits: [] }, true)).toBe(
      "Chía: sin reglas de pico y placa cargadas.",
    );
    expect(picoBannerLine({ ...row, weekday: 99 }, false)).toContain("día elegido");
  });

  it("picoTag", () => {
    const base = { restricted: false, message: "" };
    expect(picoTag({ ...base, status: "restricted", restricted: true })).toEqual({
      label: "pico",
      tone: "warn",
    });
    expect(picoTag({ ...base, status: "ok" })).toEqual({ label: "OK", tone: "ok" });
    expect(picoTag({ ...base, status: "no_rules" }).tone).toBe("muted");
    expect(picoTag({ ...base, status: "not_applicable" }).label).toBe("N/A");
    expect(picoTag(null).label).toBe("N/A");
  });

  it("picoBlockMessage solo reconoce el 409 estructurado de pico y placa", () => {
    expect(picoBlockMessage({ code: "pico_restricted", message: "Pico en Chía" })).toBe(
      "Pico en Chía",
    );
    expect(picoBlockMessage({ code: "pico_restricted" })).toContain("Pico y placa");
    expect(picoBlockMessage({ code: "otro", message: "x" })).toBeNull();
    expect(picoBlockMessage("Ese vehículo está inactivo")).toBeNull();
    expect(picoBlockMessage(null)).toBeNull();
    expect(picoBlockMessage(undefined)).toBeNull();
  });

  it("normalizePlate / isValidPlate espejan el backend", () => {
    expect(normalizePlate(" abc-123 ")).toBe("ABC123");
    expect(isValidPlate("abc 123")).toBe(true);
    expect(isValidPlate("ABC12D")).toBe(true);
    expect(isValidPlate("ABCD")).toBe(false);
    expect(isValidPlate("ABC12345")).toBe(false);
    expect(isValidPlate("!!!")).toBe(false);
    expect(isValidPlate("")).toBe(false);
  });
});
