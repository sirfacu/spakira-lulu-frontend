import { describe, expect, it } from "vitest";
import {
  buildOwnerTimeline,
  canAccessOwnerTimeline,
  canChangePickup,
  clampOwnerFilter,
  filterTimeline,
  formatAppointmentHour,
  hospitalizationBedLabel,
  hotelKindLabel,
  hotelStatusLabel,
  isPickupMode,
  isSpaAgendaService,
  isTimelineBlocked,
  ownerFilterChips,
  ownerTimelineModules,
  safePaymentUrl,
  showOwnerTimelineNav,
  splitUpcomingPast,
  todayIso,
  vetAppointmentStatusLabel,
  vetExamStatusLabel,
  vetHospitalizationStatusLabel,
  type OwnerHotelReservation,
  type OwnerVetAppointment,
  type OwnerVetHospitalization,
} from "../owner-timeline";
import { canAccessPath } from "../roles";

const cliente = { role: "cliente" };

function res(over: Partial<OwnerHotelReservation> = {}): OwnerHotelReservation {
  return {
    id: "r1",
    service_kind: "overnight",
    status: "confirmed",
    starts_on: "2026-12-12",
    ends_on: "2026-12-15",
    pickup_mode: "business_both",
    pet_id: "p1",
    pet_name: "Toby",
    ...over,
  };
}

describe("owner timeline · visibilidad por módulos ON", () => {
  it("solo spa cuando hotel y vet están apagados; sin link de menú", () => {
    expect(ownerTimelineModules(cliente)).toEqual(["spa"]);
    expect(showOwnerTimelineNav(cliente)).toBe(false);
    expect(ownerFilterChips(["spa"])).toEqual([]);
  });

  it("hotel ON agrega hotel; colegio no es módulo ni chip aparte", () => {
    const mods = ownerTimelineModules({ ...cliente, hotel_enabled: true });
    expect(mods).toEqual(["spa", "hotel"]);
    expect(showOwnerTimelineNav({ ...cliente, hotel_enabled: true })).toBe(true);
    expect(ownerFilterChips(mods)).toEqual(["all", "spa", "hotel"]);
    expect(ownerFilterChips(mods)).not.toContain("colegio");
  });

  it("vet ON agrega vet; ambos ON mantiene el orden spa/hotel/vet", () => {
    expect(ownerTimelineModules({ ...cliente, veterinary_enabled: true })).toEqual(["spa", "vet"]);
    expect(
      ownerTimelineModules({ ...cliente, hotel_enabled: true, veterinary_enabled: true }),
    ).toEqual(["spa", "hotel", "vet"]);
  });

  it("flags falsos o ausentes no activan módulos", () => {
    expect(
      ownerTimelineModules({ ...cliente, hotel_enabled: false, veterinary_enabled: false }),
    ).toEqual(["spa"]);
  });

  it("staff y sin usuario no ven la timeline del dueño", () => {
    for (const u of [
      { role: "admin", hotel_enabled: true },
      { role: "colaborador", hotel_enabled: true },
    ]) {
      expect(canAccessOwnerTimeline(u)).toBe(false);
      expect(ownerTimelineModules(u)).toEqual([]);
      expect(showOwnerTimelineNav(u)).toBe(false);
    }
    expect(canAccessOwnerTimeline(undefined)).toBe(false);
    expect(canAccessOwnerTimeline(null)).toBe(false);
    expect(showOwnerTimelineNav(undefined)).toBe(false);
  });

  it("filtro de un módulo que se apagó vuelve a Todos", () => {
    expect(clampOwnerFilter("hotel", ["spa"])).toBe("all");
    expect(clampOwnerFilter("hotel", ["spa", "hotel"])).toBe("hotel");
    expect(clampOwnerFilter("all", ["spa"])).toBe("all");
  });
});

describe("owner timeline · guard de ruta (roles.ts intacto)", () => {
  it("cliente no obtiene /panel/mis-servicios por canAccessPath: el guard propio decide", () => {
    // La ruta no es un PANEL_MODULE; no se abre por accidente a otros roles vía roles.ts.
    expect(canAccessPath("cliente", "/panel/mis-servicios")).toBe(false);
    expect(canAccessOwnerTimeline({ role: "cliente" })).toBe(true);
  });

  it("guard de la ruta: cliente con hotel o vet entra; solo spa o staff no", () => {
    const allow = (u: Parameters<typeof canAccessOwnerTimeline>[0]) =>
      canAccessOwnerTimeline(u) && showOwnerTimelineNav(u);
    expect(allow({ role: "cliente", hotel_enabled: true })).toBe(true);
    expect(allow({ role: "cliente", veterinary_enabled: true })).toBe(true);
    expect(allow({ role: "cliente" })).toBe(false);
    expect(allow({ role: "admin", hotel_enabled: true })).toBe(false);
    expect(allow({ role: "colaborador", veterinary_enabled: true })).toBe(false);
    expect(allow(null)).toBe(false);
  });
});

describe("owner timeline · traslado (misma regla que el backend)", () => {
  const today = "2026-12-10";
  it("editable si starts_on es hoy o futuro", () => {
    expect(canChangePickup(res({ starts_on: "2026-12-10" }), today)).toBe(true);
    expect(canChangePickup(res({ starts_on: "2026-12-11" }), today)).toBe(true);
  });
  it("bloqueado si starts_on es pasado (aunque la estadía siga en curso)", () => {
    expect(canChangePickup(res({ starts_on: "2026-12-09", ends_on: "2026-12-12" }), today)).toBe(
      false,
    );
  });
  it("bloqueado si está cancelada", () => {
    expect(canChangePickup(res({ status: "cancelled" }), today)).toBe(false);
  });
  it("acepta starts_on con hora (ISO largo)", () => {
    expect(canChangePickup(res({ starts_on: "2026-12-10T00:00:00" }), today)).toBe(true);
  });
  it("isPickupMode solo acepta los 3 valores de la API", () => {
    expect(isPickupMode("business_both")).toBe(true);
    expect(isPickupMode("owner_both")).toBe(true);
    expect(isPickupMode("business_drop_owner_pick")).toBe(true);
    expect(isPickupMode("pickup_all")).toBe(false);
    expect(isPickupMode(null)).toBe(false);
  });
  it("todayIso es fecha local YYYY-MM-DD", () => {
    expect(todayIso(new Date(2026, 11, 5, 23, 59))).toBe("2026-12-05");
  });
});

describe("owner timeline · Bold CTA", () => {
  it("solo https de bold.co", () => {
    expect(safePaymentUrl("https://checkout.bold.co/payment/LNK_abc")).toContain(
      "checkout.bold.co",
    );
    expect(safePaymentUrl("https://bold.co/x")).toBe("https://bold.co/x");
  });
  it("rechaza http, otros hosts, lookalikes y basura", () => {
    expect(safePaymentUrl("http://checkout.bold.co/x")).toBeNull();
    expect(safePaymentUrl("https://evil.com/bold.co")).toBeNull();
    expect(safePaymentUrl("https://notbold.co/x")).toBeNull();
    expect(safePaymentUrl("https://bold.co.evil.com/x")).toBeNull();
    expect(safePaymentUrl("javascript:alert(1)")).toBeNull();
    expect(safePaymentUrl("")).toBeNull();
    expect(safePaymentUrl(undefined)).toBeNull();
  });
});

describe("owner timeline · armado de la lista", () => {
  const appts = [
    {
      id: "a1",
      starts_at: "2026-12-20T09:00:00",
      status: "pendiente",
      pets: { name: "Toby" },
      services: { name: "Baño" },
    },
    {
      id: "a2",
      starts_at: "2026-12-18T10:00:00",
      status: "pendiente",
      pets: { name: "Toby" },
      services: { name: "Consulta control", category: "veterinary" },
    },
    {
      id: "a3",
      starts_at: "2026-12-01T10:00:00",
      status: "cancelada",
      pets: { name: "Luna" },
      services: { name: "Baño" },
    },
  ];
  const hotel = [
    res(),
    res({
      id: "r2",
      service_kind: "daycare",
      starts_on: "2026-12-10",
      ends_on: "2026-12-10",
      pet_name: "Luna",
    }),
    res({ id: "r3", status: "cancelled" }),
  ];
  const vetAppointments: OwnerVetAppointment[] = [
    {
      id: "v1",
      starts_at: "2026-12-18T10:00:00",
      status: "confirmada",
      pet_id: "p1",
      pet_name: "Toby",
      service_name: "Consulta control",
      exams: [{ exam_name: "Hemograma", status: "ordenado" }],
    },
  ];

  it("une módulos ON ordenados por fecha; canceladas fuera; colegio queda dentro de hotel", () => {
    const items = buildOwnerTimeline({
      modules: ["spa", "hotel", "vet"],
      hotel,
      appointments: appts,
      vetAppointments,
    });
    expect(items.map((i) => i.key)).toEqual(["hotel:r2", "hotel:r1", "vet:v1", "appt:a1"]);
    const daycare = items.find((i) => i.key === "hotel:r2")!;
    expect(daycare.module).toBe("hotel");
    expect(daycare.kind).toBe("hotel-daycare");
  });

  it("consulta de noche: el día es el local, no el de la fecha UTC", () => {
    const night = new Date(2026, 11, 20, 23, 30);
    const [item] = buildOwnerTimeline({
      modules: ["vet"],
      hotel: [],
      appointments: [],
      vetAppointments: [{ ...vetAppointments[0]!, starts_at: night.toISOString() }],
    });
    expect(item?.startsOn).toBe("2026-12-20");
  });

  it("hotel OFF: no aparece hotel aunque la API lo devuelva", () => {
    const items = buildOwnerTimeline({ modules: ["spa"], hotel, appointments: appts });
    expect(items.some((i) => i.module === "hotel")).toBe(false);
  });

  it("vet OFF: cita vet no se mezcla en spa ni se muestra", () => {
    const items = buildOwnerTimeline({
      modules: ["spa", "hotel"],
      hotel: [],
      appointments: appts,
      vetAppointments,
    });
    expect(items.map((i) => i.key)).toEqual(["appt:a1"]);
  });

  it("cita de /appointments con categoría veterinary no se muestra como spa ni como vet", () => {
    const items = buildOwnerTimeline({
      modules: ["spa", "vet"],
      hotel: [],
      appointments: appts,
    });
    expect(items.map((i) => i.key)).toEqual(["appt:a1"]);
  });

  it("sin categoría en la cita (API actual) → spa, nunca vet", () => {
    const items = buildOwnerTimeline({
      modules: ["spa", "vet"],
      hotel: [],
      appointments: appts.slice(0, 1),
    });
    expect(items[0]?.module).toBe("spa");
  });

  it("filtro por módulo y particiona próximos/anteriores", () => {
    const items = buildOwnerTimeline({
      modules: ["spa", "hotel", "vet"],
      hotel,
      appointments: appts,
      vetAppointments,
    });
    expect(filterTimeline(items, "vet").map((i) => i.key)).toEqual(["vet:v1"]);
    expect(filterTimeline(items, "all")).toHaveLength(4);
    const { upcoming, past } = splitUpcomingPast(items, "2026-12-11");
    expect(past.map((i) => i.key)).toEqual(["hotel:r2"]);
    expect(upcoming.map((i) => i.key)).toEqual(["hotel:r1", "vet:v1", "appt:a1"]);
  });

  it("etiquetas hotel", () => {
    expect(hotelKindLabel("daycare")).toBe("Colegio");
    expect(hotelKindLabel("overnight")).toBe("Estadía");
    expect(hotelStatusLabel("confirmed", "in_house")).toBe("En el hotel");
    expect(hotelStatusLabel("cancelled")).toBe("Cancelada");
  });

  it("estados de consulta y examen en español; hora de la cita", () => {
    expect(vetAppointmentStatusLabel("confirmada")).toBe("Confirmada");
    expect(vetAppointmentStatusLabel("terminada")).toBe("Terminada");
    expect(vetExamStatusLabel("ordenado")).toBe("Pedido");
    expect(isSpaAgendaService("spa")).toBe(true);
    expect(isSpaAgendaService(undefined)).toBe(true);
    expect(isSpaAgendaService("veterinary")).toBe(false);
    expect(formatAppointmentHour("2026-12-18T15:30:00")).toMatch(/\d{1,2}:\d{2}/);
  });
});

describe("owner timeline · internación", () => {
  const today = "2026-12-26";
  const hosp = (over: Partial<OwnerVetHospitalization> = {}): OwnerVetHospitalization => ({
    id: "h1",
    pet_id: "p1",
    pet_name: "Toby",
    status: "active",
    bed_code: "H-01",
    bed_label: "Habitación 1",
    location_name: "Chía",
    admitted_at: "2026-12-20T09:30:00",
    discharged_at: null,
    ...over,
  });
  const build = (vetHospitalizations: OwnerVetHospitalization[], modules = ["spa", "vet"]) =>
    buildOwnerTimeline({
      modules: modules as Parameters<typeof buildOwnerTimeline>[0]["modules"],
      hotel: [],
      appointments: [],
      vetHospitalizations,
      today,
    });

  it("internada desde hace días sigue en próximos, con hora de ingreso", () => {
    const items = build([hosp()]);
    expect(items[0]).toMatchObject({
      key: "hosp:h1",
      module: "vet",
      kind: "vet-hospitalization",
      startsOn: "2026-12-20",
      startsAt: "2026-12-20T09:30:00",
      statusLabel: "Internada",
      title: "Internación · Toby",
    });
    expect(splitUpcomingPast(items, today).upcoming).toHaveLength(1);
  });

  it("dada de alta termina el día del alta y pasa a anteriores", () => {
    const items = build([hosp({ status: "discharged", discharged_at: "2026-12-22T17:00:00" })]);
    expect(items[0]?.endsOn).toBe("2026-12-22");
    expect(items[0]?.statusLabel).toBe("Dada de alta");
    expect(splitUpcomingPast(items, today).past).toHaveLength(1);
  });

  it("cancelada, estado desconocido o módulo apagado: no se muestra", () => {
    expect(build([hosp({ status: "cancelled" }), hosp({ status: "otro" })])).toEqual([]);
    expect(build([hosp()], ["spa"])).toEqual([]);
  });

  it("habitación: nombre y código, sin repetir ni inventar", () => {
    expect(hospitalizationBedLabel(hosp())).toBe("Habitación 1 (H-01)");
    expect(hospitalizationBedLabel(hosp({ bed_label: null }))).toBe("H-01");
    expect(hospitalizationBedLabel(hosp({ bed_label: "H-01" }))).toBe("H-01");
    expect(hospitalizationBedLabel(hosp({ bed_label: null, bed_code: null }))).toBe("");
  });

  it("etiquetas de estado", () => {
    expect(vetHospitalizationStatusLabel("active")).toBe("Internada");
    expect(vetHospitalizationStatusLabel("discharged")).toBe("Dada de alta");
    expect(vetHospitalizationStatusLabel("cancelled")).toBeNull();
  });
});

describe("owner timeline · consent gate C bloqueante", () => {
  it("pendientes > 0 bloquea; 0 / null / undefined no", () => {
    expect(isTimelineBlocked(1)).toBe(true);
    expect(isTimelineBlocked(3)).toBe(true);
    expect(isTimelineBlocked(0)).toBe(false);
    expect(isTimelineBlocked(null)).toBe(false);
    expect(isTimelineBlocked(undefined)).toBe(false);
  });
});
