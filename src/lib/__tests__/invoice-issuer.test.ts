import { describe, expect, it } from "vitest";
import {
  normalizeInstagram,
  normalizeTaxId,
  validateDianPrep,
  validateIssuer,
  vatChoiceFromApi,
  vatChoiceToApi,
} from "@/lib/invoice-issuer";

describe("normalizeInstagram", () => {
  it.each([
    "spaprueba_",
    "@spaprueba_",
    "https://www.instagram.com/spaprueba_/",
    "instagram.com/spaprueba_?hl=es",
  ])("guarda solo el usuario (%s)", (raw) => {
    expect(normalizeInstagram(raw)).toBe("spaprueba_");
  });

  it("vacío queda vacío", () => {
    expect(normalizeInstagram("   ")).toBe("");
  });

  it.each(["spa prueba", "https://evil.test/spaprueba", "a".repeat(31)])("rechaza %s", (raw) => {
    expect(normalizeInstagram(raw)).toBeNull();
  });
});

describe("normalizeTaxId", () => {
  it("compacta espacios y acepta NIT con DV", () => {
    expect(normalizeTaxId("  900.123.456-7 ")).toBe("900.123.456-7");
  });
  it.each(["NIT900", "-900", "900<script>"])("rechaza %s", (raw) => {
    expect(normalizeTaxId(raw)).toBeNull();
  });
});

describe("validateIssuer", () => {
  it("sin errores con datos válidos o vacíos", () => {
    expect(validateIssuer({ legalName: "", taxId: "", instagram: "" })).toEqual({});
    expect(
      validateIssuer({ legalName: "Ana Pérez", taxId: "900123456-7", instagram: "@spa" }),
    ).toEqual({});
  });
  it("marca cada campo inválido", () => {
    const errors = validateIssuer({ legalName: "A".repeat(121), taxId: "abc", instagram: "a b" });
    expect(Object.keys(errors).sort()).toEqual(["instagram", "legalName", "taxId"]);
  });
});

describe("validateDianPrep", () => {
  const filled = {
    enabled: true,
    resolution: "18764000001234",
    prefix: "SKFE",
    rangeFrom: "1",
    rangeTo: "5000",
    validFrom: "2026-01-01",
    validTo: "2027-01-01",
  };

  it("apagado no exige campos", () => {
    expect(validateDianPrep({ ...filled, enabled: false, resolution: "" })).toEqual({});
  });

  it("prendido y completo no marca errores", () => {
    expect(validateDianPrep(filled)).toEqual({});
  });

  it("prendido exige resolución, rango y vigencia coherentes", () => {
    const errors = validateDianPrep({
      ...filled,
      resolution: "",
      rangeFrom: "10",
      rangeTo: "2",
      validFrom: "2027-01-01",
      validTo: "2026-01-01",
    });
    expect(errors.dianResolution).toBeTruthy();
    expect(errors.dianRangeTo).toBeTruthy();
    expect(errors.dianValidTo).toBeTruthy();
  });
});

describe("IVA", () => {
  it("ida y vuelta entre el select y la API", () => {
    expect(vatChoiceFromApi(null)).toBe("");
    expect(vatChoiceFromApi(false)).toBe("no");
    expect(vatChoiceFromApi(true)).toBe("yes");
    expect(vatChoiceToApi("")).toBeNull();
    expect(vatChoiceToApi("no")).toBe(false);
    expect(vatChoiceToApi("yes")).toBe(true);
  });
});
