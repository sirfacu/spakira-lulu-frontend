import { describe, expect, it } from "vitest";
import { homeModuleChips, homeModuleLabel, servicesForHomeModule } from "@/lib/home-module-chips";

const services = [
  { name: "Baño", category: "spa" },
  { name: "Solo noche", category: "hotel" },
  { name: "Cirugías", category: "veterinary" },
];

describe("home module chips", () => {
  it("keeps the home as it is when hotel and veterinary are off", () => {
    expect(homeModuleChips(false, false)).toEqual(["spa"]);
    expect(servicesForHomeModule(services, "spa").map((service) => service.name)).toEqual(["Baño"]);
  });

  it("splits spa, hotel and veterinary when those modules are on", () => {
    expect(homeModuleChips(true, true)).toEqual(["spa", "hotel", "veterinary"]);
    expect(servicesForHomeModule(services, "hotel").map((service) => service.name)).toEqual(["Solo noche"]);
    expect(servicesForHomeModule(services, "veterinary").map((service) => service.name)).toEqual(["Cirugías"]);
    expect(servicesForHomeModule(services, "spa").map((service) => service.name)).toEqual(["Baño"]);
    expect(homeModuleLabel("hotel")).toBe("Hotel");
  });
});
