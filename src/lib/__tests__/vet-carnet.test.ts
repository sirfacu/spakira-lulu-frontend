import { describe, expect, it } from "vitest";
import {
  EMPTY_DOSE_FORM,
  canConfirmDoses,
  canOpenCarnet,
  carnetAudience,
  carnetBasePath,
  chunk,
  crestInitials,
  doseFormToBody,
  doseStatusMeta,
  formatCarnetDate,
  formatStampDate,
  labelFileError,
  reminderText,
  todayBogotaIso,
  validateDoseForm,
  validationLabel,
} from "../vet-carnet";

const TODAY = "2026-12-10";
const ok = {
  vaccine_name: "Antirrábica",
  applied_on: "2026-11-10",
  lot: "AB-4421",
  next_due_on: "2027-11-10",
  veterinarian_tp: "",
};

describe("canOpenCarnet — módulo Veterinaria gobierna la entrada", () => {
  it("módulo OFF oculta para todos los roles", () => {
    expect(canOpenCarnet({ role: "cliente", veterinary_enabled: false })).toBe(false);
    expect(canOpenCarnet({ role: "admin", veterinary_enabled: false })).toBe(false);
    expect(canOpenCarnet({ role: "colaborador", veterinary_enabled: false, veterinary_capabilities: ["vet.write"] })).toBe(false);
    expect(canOpenCarnet({ role: "cliente" })).toBe(false); // flag ausente = OFF
  });

  it("módulo ON: cliente y admin sí; colaborador solo con alguna vet.*", () => {
    expect(canOpenCarnet({ role: "cliente", veterinary_enabled: true })).toBe(true);
    expect(canOpenCarnet({ role: "admin", veterinary_enabled: true })).toBe(true);
    expect(canOpenCarnet({ role: "colaborador", veterinary_enabled: true, veterinary_capabilities: ["vet.schedule"] })).toBe(true);
    expect(canOpenCarnet({ role: "colaborador", veterinary_enabled: true, veterinary_capabilities: [] })).toBe(false);
    expect(canOpenCarnet({ role: "colaborador", veterinary_enabled: true, veterinary_capabilities: ["hotel.operate"] })).toBe(false);
  });

  it("sin usuario: no (rol desconocido cae a cliente por normalizeRole, igual que el resto del panel)", () => {
    expect(canOpenCarnet(null)).toBe(false);
    expect(canOpenCarnet(undefined)).toBe(false);
  });
});

describe("canConfirmDoses / carnetAudience", () => {
  it("solo admin o vet.write confirman; recepción (vet.schedule) no; cliente no", () => {
    expect(canConfirmDoses({ role: "admin", veterinary_enabled: true })).toBe(true);
    expect(canConfirmDoses({ role: "colaborador", veterinary_enabled: true, veterinary_capabilities: ["vet.write"] })).toBe(true);
    expect(canConfirmDoses({ role: "colaborador", veterinary_enabled: true, veterinary_capabilities: ["vet.schedule"] })).toBe(false);
    expect(canConfirmDoses({ role: "cliente", veterinary_enabled: true })).toBe(false);
    expect(canConfirmDoses({ role: "admin", veterinary_enabled: false })).toBe(false);
  });

  it("cliente usa /me, staff usa /veterinary", () => {
    expect(carnetAudience({ role: "cliente" })).toBe("owner");
    expect(carnetAudience({ role: "admin" })).toBe("staff");
    expect(carnetBasePath("abc", "owner")).toBe("/me/pets/abc/carnet");
    expect(carnetBasePath("abc", "staff")).toBe("/veterinary/pets/abc/carnet");
  });

  it("escapa el id de mascota en la ruta", () => {
    expect(carnetBasePath("../x?y", "owner")).toBe("/me/pets/..%2Fx%3Fy/carnet");
  });
});

describe("fechas sin corrimiento de zona", () => {
  it("formatCarnetDate / formatStampDate", () => {
    expect(formatCarnetDate("2026-11-10")).toBe("10 nov 2026");
    expect(formatCarnetDate("2027-01-01")).toBe("1 ene 2027");
    expect(formatStampDate("2026-11-10")).toBe("10/11/26");
    expect(formatCarnetDate(null)).toBe("—");
    expect(formatCarnetDate("infinity")).toBe("—");
    expect(formatCarnetDate("2026-13-40")).toBe("—");
    expect(formatStampDate("")).toBe("—");
  });

  it("todayBogotaIso usa el día civil de Bogotá, no UTC", () => {
    // 2026-12-11 03:00Z = 2026-12-10 22:00 Bogotá
    expect(todayBogotaIso(new Date("2026-12-11T03:00:00Z"))).toBe("2026-12-10");
    expect(todayBogotaIso(new Date("2026-12-11T05:00:00Z"))).toBe("2026-12-11");
  });
});

describe("presentación", () => {
  it("doseStatusMeta no depende solo del color (siempre hay texto)", () => {
    expect(doseStatusMeta({ status: "overdue", validation_status: "vet_confirmed" })).toEqual({ label: "Vencida", tone: "danger" });
    expect(doseStatusMeta({ status: "upcoming", validation_status: "none" }).label).toBe("Próxima");
    expect(doseStatusMeta({ status: "valid", validation_status: "none" }).label).toBe("Vigente");
    expect(doseStatusMeta({ status: "none", validation_status: "none" }).tone).toBe("muted");
  });

  it("validationLabel distingue dueño de MV", () => {
    expect(validationLabel("vet_confirmed")).toContain("MV");
    expect(validationLabel("owner_submitted")).toContain("pendiente");
    expect(validationLabel(undefined)).toBe("Sin validar");
  });

  it("reminderText: hoy / mañana / N días", () => {
    expect(reminderText({ vaccine_name: "Rabia", days_until: 0, window: 0 })).toBe("Rabia: vence hoy");
    expect(reminderText({ vaccine_name: "Rabia", days_until: 1, window: 7 })).toBe("Rabia: vence mañana");
    expect(reminderText({ vaccine_name: "Rabia", days_until: 12, window: 15 })).toBe("Rabia: vence en 12 días");
  });

  it("chunk reparte los sellos por hoja", () => {
    expect(chunk([1, 2, 3, 4, 5], 4)).toEqual([[1, 2, 3, 4], [5]]);
    expect(chunk([], 4)).toEqual([]);
    expect(chunk([1], 4)).toEqual([[1]]);
    expect(() => chunk([1], 0)).toThrow();
  });

  it("crestInitials", () => {
    expect(crestInitials("Spa Kira")).toBe("SK");
    expect(crestInitials("República de los Peluditos")).toBe("RD");
    expect(crestInitials("  ")).toBe("•");
    expect(crestInitials(null)).toBe("•");
  });
});

describe("validateDoseForm (espejo del backend)", () => {
  it("formulario válido", () => {
    expect(validateDoseForm(ok, { today: TODAY })).toBeNull();
    expect(validateDoseForm({ ...ok, next_due_on: "", lot: "" }, { today: TODAY })).toBeNull();
  });

  it("nombre obligatorio y acotado", () => {
    expect(validateDoseForm({ ...ok, vaccine_name: "   " }, { today: TODAY })).toMatch(/nombre/);
    expect(validateDoseForm({ ...ok, vaccine_name: "x".repeat(121) }, { today: TODAY })).toMatch(/largo/);
    expect(validateDoseForm({ ...ok, lot: "L".repeat(61) }, { today: TODAY })).toMatch(/lote/i);
  });

  it("fechas: obligatoria, futura, antigua, orden, infinito/basura", () => {
    expect(validateDoseForm({ ...ok, applied_on: "" }, { today: TODAY })).toMatch(/aplicación/);
    expect(validateDoseForm({ ...ok, applied_on: "2026-12-11" }, { today: TODAY })).toMatch(/futura/);
    expect(validateDoseForm({ ...ok, applied_on: TODAY }, { today: TODAY })).toBeNull();
    expect(validateDoseForm({ ...ok, applied_on: "1999-12-31" }, { today: TODAY })).toMatch(/antigua/);
    expect(validateDoseForm({ ...ok, next_due_on: "2026-11-09" }, { today: TODAY })).toMatch(/anterior/);
    expect(validateDoseForm({ ...ok, next_due_on: "9999-12-31" }, { today: TODAY })).toMatch(/lejos/);
    expect(validateDoseForm({ ...ok, next_due_on: "infinity" }, { today: TODAY })).toMatch(/inválida/);
    expect(validateDoseForm({ ...ok, applied_on: "NaN" }, { today: TODAY })).toMatch(/aplicación/);
    expect(validateDoseForm({ ...ok, next_due_on: "2027-02-31" }, { today: TODAY })).toMatch(/inválida/);
    expect(validateDoseForm({ ...ok, next_due_on: "2027-11-10x" }, { today: TODAY })).toMatch(/inválida/);
  });

  it("staff exige TP", () => {
    expect(validateDoseForm(ok, { today: TODAY, requireTp: true })).toMatch(/TP/);
    expect(validateDoseForm({ ...ok, veterinarian_tp: "ab" }, { today: TODAY, requireTp: true })).toMatch(/TP/);
    expect(validateDoseForm({ ...ok, veterinarian_tp: "MV-1234" }, { today: TODAY, requireTp: true })).toBeNull();
    expect(validateDoseForm({ ...ok, veterinarian_tp: "M".repeat(41) }, { today: TODAY, requireTp: true })).toMatch(/larga/);
  });
});

describe("doseFormToBody", () => {
  it("dueño: nunca manda TP ni estado", () => {
    const body = doseFormToBody({ ...ok, veterinarian_tp: "MV-1" }, { withTp: false });
    expect(body).toEqual({ vaccine_name: "Antirrábica", applied_on: "2026-11-10", lot: "AB-4421", next_due_on: "2027-11-10" });
    expect("veterinarian_tp" in body).toBe(false);
    expect("validation_status" in body).toBe(false);
  });

  it("vacíos → null; staff manda TP", () => {
    const body = doseFormToBody({ ...EMPTY_DOSE_FORM, vaccine_name: " Rabia ", applied_on: "2026-01-01", veterinarian_tp: " MV-9 " }, { withTp: true });
    expect(body).toEqual({ vaccine_name: "Rabia", applied_on: "2026-01-01", lot: null, next_due_on: null, veterinarian_tp: "MV-9" });
  });
});

describe("labelFileError", () => {
  it("acepta JPG/PNG ≤ 5 MB; rechaza el resto", () => {
    expect(labelFileError({ type: "image/jpeg", size: 1000 })).toBeNull();
    expect(labelFileError({ type: "image/png", size: 5 * 1024 * 1024 })).toBeNull();
    expect(labelFileError({ type: "image/png", size: 5 * 1024 * 1024 + 1 })).toMatch(/5 MB/);
    expect(labelFileError({ type: "image/gif", size: 10 })).toMatch(/JPG o PNG/);
    expect(labelFileError({ type: "application/pdf", size: 10 })).toMatch(/JPG o PNG/);
    expect(labelFileError({ type: "image/jpeg", size: 0 })).toMatch(/vacío/);
    expect(labelFileError(null)).toMatch(/Elegí/);
  });
});
