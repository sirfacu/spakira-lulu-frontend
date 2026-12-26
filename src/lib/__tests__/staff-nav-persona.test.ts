import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ACCESS_DENIED_MESSAGE,
  PANEL_MODULES,
  homeForRole,
  homeForUser,
  inventoryModulesForUser,
  isPanelNavVisible,
  prioritizeModuleBlocks,
  staffPersona,
  veterinarySections,
  hotelSections,
  type StaffNavUser,
} from "../roles";
import { consumeAccessDenied, rememberAccessDenied } from "../access-denied";

const SPA_MODULES = ["agenda", "mascotas", "propietarios", "precios", "inventario"];
const ALL_MODULES = PANEL_MODULES.map((m) => m.id) as string[];

const admin: StaffNavUser = {
  role: "admin",
  modules: ALL_MODULES,
  veterinary_enabled: true,
  hotel_enabled: true,
};
const spa: StaffNavUser = {
  role: "colaborador",
  modules: SPA_MODULES,
  veterinary_enabled: true,
  hotel_enabled: true,
  veterinary_capabilities: [],
  hotel_capabilities: [],
};
const hotel: StaffNavUser = {
  ...spa,
  hotel_capabilities: ["hotel.operate"],
};
const vet: StaffNavUser = {
  ...spa,
  veterinary_capabilities: ["vet.write", "vet.exam", "vet.schedule"],
};
const vetDesk: StaffNavUser = {
  ...spa,
  veterinary_capabilities: ["vet.schedule"],
};
const multi: StaffNavUser = {
  ...spa,
  veterinary_capabilities: ["vet.exam"],
  hotel_capabilities: ["hotel.operate"],
};
const cliente: StaffNavUser = {
  role: "cliente",
  modules: ["agenda", "mascotas", "precios", "propietarios"],
  veterinary_enabled: true,
  hotel_enabled: true,
};

const NAV_PATHS = PANEL_MODULES.map((m) => m.path);
const visible = (user: StaffNavUser) => NAV_PATHS.filter((p) => isPanelNavVisible(user, p));

describe("staffPersona", () => {
  it("derives persona from role + caps + module flags", () => {
    expect(staffPersona(admin)).toBe("admin");
    expect(staffPersona(cliente)).toBe("cliente");
    expect(staffPersona(spa)).toBe("spa");
    expect(staffPersona(hotel)).toBe("hotel");
    expect(staffPersona(vet)).toBe("vet");
    expect(staffPersona(vetDesk)).toBe("vet");
    expect(staffPersona(multi)).toBe("multi");
  });

  it("ignores caps when the tenant flag is off", () => {
    expect(staffPersona({ ...hotel, hotel_enabled: false })).toBe("spa");
    expect(staffPersona({ ...vet, veterinary_enabled: false })).toBe("spa");
  });

  it("does not take hotel.operate inside veterinary_capabilities as a vet cap", () => {
    // /auth/me devuelve todas las caps en veterinary_capabilities (incluye hotel.operate).
    expect(
      staffPersona({ ...spa, veterinary_capabilities: ["hotel.operate"], hotel_capabilities: [] }),
    ).toBe("spa");
  });
});

describe("sidebar matrix (mock A)", () => {
  it("admin sees every panel module", () => {
    expect(visible(admin)).toEqual(NAV_PATHS);
  });

  it("spa colaborador: agenda, mascotas, usuarios, servicios, inventario; no vet/hotel/admin", () => {
    expect(visible(spa)).toEqual([
      "/panel/agenda",
      "/panel/inventario",
      "/panel/mascotas",
      "/panel/propietarios",
      "/panel/precios",
    ]);
    expect(veterinarySections(spa)).toEqual([]);
    expect(hotelSections(spa)).toEqual([]);
  });

  it("hotel operate: Hotel (Ocupación, Recepción; Rutas es menú aparte) + Mascotas/Usuarios/Servicios; sin agenda ni inventario", () => {
    expect(visible(hotel)).toEqual(["/panel/mascotas", "/panel/propietarios", "/panel/precios"]);
    expect(hotelSections(hotel).map((s) => s.id)).toEqual(["ocupacion", "recepcion"]);
    expect(veterinarySections(hotel)).toEqual([]);
  });

  it("vet clínico: Veterinaria + Mi agenda y Mascotas; sin hotel, usuarios ni inventario", () => {
    expect(visible(vet)).toEqual(["/panel/agenda", "/panel/mascotas", "/panel/precios"]);
    expect(veterinarySections(vet).map((s) => s.id)).toEqual([
      "consultas",
      "ordenes",
      "hospitalizacion",
      "cobro",
    ]);
    expect(hotelSections(vet)).toEqual([]);
  });

  it("multi-puesto (vet + hotel) no se recorta", () => {
    expect(visible(multi)).toEqual(visible(spa));
  });

  it("override del admin (modules_custom) manda sobre la persona", () => {
    const custom = { ...hotel, modules_custom: true, modules: ["agenda", "ventas", "mascotas"] };
    expect(visible(custom)).toEqual(["/panel/agenda", "/panel/ventas", "/panel/mascotas"]);
  });

  it("nunca muestra lo que el módulo no permite", () => {
    for (const user of [spa, hotel, vet, multi, cliente]) {
      for (const p of ["/panel/permisos", "/panel/reportes", "/panel/configuracion", "/panel/personal"]) {
        expect(isPanelNavVisible(user, p)).toBe(false);
      }
    }
    expect(isPanelNavVisible(cliente, "/panel/inventario")).toBe(false);
  });

  it("persona de oficio lleva su bloque arriba; spa/admin no se reordenan", () => {
    const blocks = [
      { id: "mascotas", kind: "link" },
      { id: "veterinaria", kind: "module" },
      { id: "hotel", kind: "module" },
      { id: "rutas", kind: "module" },
    ];
    expect(prioritizeModuleBlocks(vet, blocks).map((b) => b.id)).toEqual([
      "veterinaria",
      "mascotas",
      "hotel",
      "rutas",
    ]);
    expect(prioritizeModuleBlocks(hotel, blocks).map((b) => b.id)).toEqual([
      "hotel",
      "mascotas",
      "veterinaria",
      "rutas",
    ]);
    expect(prioritizeModuleBlocks(spa, blocks)).toEqual(blocks);
    expect(prioritizeModuleBlocks(admin, blocks)).toEqual(blocks);
    expect(prioritizeModuleBlocks(multi, blocks)).toEqual(blocks);
  });
});

describe("homeForUser (landing)", () => {
  it("admin → dashboard; spa → agenda", () => {
    expect(homeForUser(admin)).toBe("/panel");
    expect(homeForUser(spa)).toBe("/panel/agenda");
  });

  it("hotel operate → Ocupación (primera sección de Hotel)", () => {
    expect(homeForUser(hotel)).toBe("/panel/hotel");
  });

  it("vet clínico → Consultas; recepción vet (solo schedule) → Hospitalización", () => {
    expect(homeForUser(vet)).toBe("/panel/veterinaria/consultas");
    expect(homeForUser(vetDesk)).toBe("/panel/veterinaria/hospitalizacion");
  });

  it("multi-puesto y cliente conservan el landing de siempre", () => {
    expect(homeForUser(multi)).toBe("/panel/agenda");
    expect(homeForUser(cliente)).toBe(homeForRole("cliente", cliente.modules));
    expect(homeForUser(cliente)).toBe("/panel/precios");
  });

  it("no manda a una ruta que la guía rebota (colaborador sin agenda)", () => {
    expect(homeForUser({ ...vet, modules: ["mascotas"], veterinary_capabilities: [] })).toBe(
      "/panel/mascotas",
    );
    expect(
      homeForUser({
        ...multi,
        modules: ["modulo-desconocido"],
        modules_custom: true,
      }),
    ).toBe("/panel/veterinaria/consultas");
  });

  it("homeForRole legacy no cambia", () => {
    expect(homeForRole("admin")).toBe("/panel");
    expect(homeForRole("colaborador")).toBe("/panel/agenda");
    expect(homeForRole("cliente")).toBe("/panel/precios");
  });

  it("landing de cada persona es una ruta que su propia guía acepta", () => {
    expect(veterinarySections(vet).some((s) => s.path === homeForUser(vet))).toBe(true);
    expect(veterinarySections(vetDesk).some((s) => s.path === homeForUser(vetDesk))).toBe(true);
    expect(hotelSections(hotel).some((s) => s.path === homeForUser(hotel))).toBe(true);
  });
});

describe("inventoryModulesForUser (chips = API Corte 1)", () => {
  it("admin: spa + los módulos ON del tenant", () => {
    expect(inventoryModulesForUser(admin)).toEqual(["spa", "veterinary", "hotel"]);
    expect(inventoryModulesForUser({ ...admin, veterinary_enabled: false })).toEqual([
      "spa",
      "hotel",
    ]);
  });

  it("colaborador spa: solo Spa aunque el tenant tenga vet y hotel ON", () => {
    expect(inventoryModulesForUser(spa)).toEqual(["spa"]);
  });

  it("vet.* habilita Veterinaria; hotel.operate habilita Hotel", () => {
    expect(inventoryModulesForUser(vet)).toEqual(["spa", "veterinary"]);
    expect(inventoryModulesForUser(vetDesk)).toEqual(["spa", "veterinary"]);
    expect(inventoryModulesForUser(hotel)).toEqual(["spa", "hotel"]);
    expect(inventoryModulesForUser(multi)).toEqual(["spa", "veterinary", "hotel"]);
  });

  it("tenant flag OFF o cliente: sin chip", () => {
    expect(inventoryModulesForUser({ ...vet, veterinary_enabled: false })).toEqual(["spa"]);
    expect(inventoryModulesForUser(cliente)).toEqual([]);
  });
});

describe("access denied notice", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("is shown once and then cleared", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("window", {
      sessionStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
      },
    });
    expect(consumeAccessDenied()).toBeNull();
    rememberAccessDenied();
    expect(consumeAccessDenied()).toBe(ACCESS_DENIED_MESSAGE);
    expect(consumeAccessDenied()).toBeNull();
  });

  it("does nothing without a browser", () => {
    expect(() => rememberAccessDenied()).not.toThrow();
    expect(consumeAccessDenied()).toBeNull();
  });
});
