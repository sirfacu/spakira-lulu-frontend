import { describe, expect, it } from "vitest";
import { activeOwnerTab, isOwnerApp, ownerTabs, upcomingForPet } from "../owner-app";
import { buildOwnerTimeline } from "../owner-timeline";
import { canAccessPath, homeForRole } from "../roles";

const owner = {
  role: "cliente",
  modules: ["agenda", "mascotas", "precios", "propietarios"],
  profile_complete: true,
  needs_pet: false,
  hotel_enabled: true,
  veterinary_enabled: true,
};
const spaOnly = { ...owner, hotel_enabled: false, veterinary_enabled: false };

describe("owner app: menú inferior", () => {
  it("muestra cinco destinos con Agendar al centro", () => {
    expect(ownerTabs(owner).map((t) => [t.label, t.to])).toEqual([
      ["Inicio", "/panel/inicio"],
      ["Mascotas", "/panel/mascotas"],
      ["Agendar", "/panel/precios"],
      ["Servicios", "/panel/mis-servicios"],
      ["Perfil", "/panel/propietarios"],
    ]);
  });

  it("con solo spa, el cuarto destino es Mi agenda", () => {
    expect(ownerTabs(spaOnly)[3]).toMatchObject({ label: "Mi agenda", to: "/panel/agenda" });
  });

  it("no aparece para staff, sin usuario ni durante el alta", () => {
    expect(isOwnerApp(null)).toBe(false);
    expect(ownerTabs({ ...owner, role: "admin" })).toEqual([]);
    expect(ownerTabs({ ...owner, profile_complete: false })).toEqual([]);
    expect(ownerTabs({ ...owner, needs_pet: true })).toEqual([]);
  });

  it("no ofrece módulos quitados al usuario ni repite destinos", () => {
    const tabs = ownerTabs({ ...spaOnly, modules: ["agenda", "propietarios"] });
    expect(tabs.map((t) => t.to)).toEqual(["/panel/agenda", "/panel/propietarios"]);
  });

  it("marca el destino activo", () => {
    expect(activeOwnerTab("/panel/inicio", owner)).toBe("inicio");
    expect(activeOwnerTab("/panel/mascotas/carnet/abc", owner)).toBe("mascotas");
    expect(activeOwnerTab("/panel/precios", owner)).toBe("agendar");
    expect(activeOwnerTab("/panel/agenda", owner)).toBe("agendar");
    expect(activeOwnerTab("/panel/agenda", spaOnly)).toBe("servicios");
    expect(activeOwnerTab("/panel/ventas", owner)).toBeNull();
  });
});

describe("owner app: acceso al inicio", () => {
  it("es del dueño con mascotas y es su página de llegada", () => {
    expect(canAccessPath("cliente", "/panel/inicio", owner.modules)).toBe(true);
    expect(canAccessPath("cliente", "/panel/inicio", ["agenda"])).toBe(false);
    expect(canAccessPath("admin", "/panel/inicio")).toBe(false);
    expect(canAccessPath("colaborador", "/panel/inicio")).toBe(false);
    expect(homeForRole("cliente", owner.modules)).toBe("/panel/inicio");
    expect(homeForRole("cliente", ["agenda"])).toBe("/panel/agenda");
  });
});

describe("owner app: lo próximo de cada mascota", () => {
  const items = buildOwnerTimeline({
    modules: ["spa", "hotel", "vet"],
    today: "2026-12-26",
    hotel: [
      {
        id: "h1",
        service_kind: "daycare",
        status: "confirmed",
        starts_on: "2026-12-30",
        ends_on: "2026-12-30",
        pet_id: "p2",
        pet_name: "Luna",
      },
    ],
    appointments: [
      { id: "a0", starts_at: "2026-12-01T10:00:00", status: "finalizada", pet_id: "p1" },
      { id: "a1", starts_at: "2026-12-29T11:00:00", status: "pendiente", pets: { id: "p1" } },
      { id: "a2", starts_at: "2026-12-26T08:00:00", status: "finalizada", pet_id: "p1" },
    ],
  });

  it("separa por id, no por nombre, y deja fuera lo pasado y lo finalizado", () => {
    expect(upcomingForPet(items, "p1", "2026-12-26").map((i) => i.key)).toEqual(["appt:a1"]);
    expect(upcomingForPet(items, "p2", "2026-12-26").map((i) => i.key)).toEqual(["hotel:h1"]);
    expect(upcomingForPet(items, "p3", "2026-12-26")).toEqual([]);
  });
});
