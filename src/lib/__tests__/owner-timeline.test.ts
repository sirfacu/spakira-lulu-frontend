import { describe, expect, it } from "vitest";
import {
  buildOwnerTimeline,
  canAccessOwnerTimeline,
  canChangePickup,
  clampOwnerFilter,
  filterTimeline,
  hotelKindLabel,
  hotelStatusLabel,
  isPickupMode,
  isTimelineBlocked,
  ownerFilterChips,
  ownerTimelineModules,
  safePaymentUrl,
  showOwnerTimelineNav,
  splitUpcomingPast,
  todayIso,
  type OwnerHotelReservation,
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

  it("une módulos ON ordenados por fecha; canceladas fuera; colegio queda dentro de hotel", () => {
    const items = buildOwnerTimeline({
      modules: ["spa", "hotel", "vet"],
      hotel,
      appointments: appts,
    });
    expect(items.map((i) => i.key)).toEqual(["hotel:r2", "hotel:r1", "appt:a2", "appt:a1"]);
    const daycare = items.find((i) => i.key === "hotel:r2")!;
    expect(daycare.module).toBe("hotel");
    expect(daycare.kind).toBe("hotel-daycare");
  });

  it("hotel OFF: no aparece hotel aunque la API lo devuelva", () => {
    const items = buildOwnerTimeline({ modules: ["spa"], hotel, appointments: appts });
    expect(items.some((i) => i.module === "hotel")).toBe(false);
  });

  it("vet OFF: cita vet no se mezcla en spa ni se muestra", () => {
    const items = buildOwnerTimeline({ modules: ["spa", "hotel"], hotel: [], appointments: appts });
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
    });
    expect(filterTimeline(items, "vet").map((i) => i.key)).toEqual(["appt:a2"]);
    expect(filterTimeline(items, "all")).toHaveLength(4);
    const { upcoming, past } = splitUpcomingPast(items, "2026-12-11");
    expect(past.map((i) => i.key)).toEqual(["hotel:r2"]);
    expect(upcoming.map((i) => i.key)).toEqual(["hotel:r1", "appt:a2", "appt:a1"]);
  });

  it("etiquetas hotel", () => {
    expect(hotelKindLabel("daycare")).toBe("Colegio");
    expect(hotelKindLabel("overnight")).toBe("Estadía");
    expect(hotelStatusLabel("confirmed", "in_house")).toBe("En el hotel");
    expect(hotelStatusLabel("cancelled")).toBe("Cancelada");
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
