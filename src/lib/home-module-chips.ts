export type HomeModule = "spa" | "hotel" | "veterinary";

export function homeModuleChips(veterinaryOn: boolean, hotelOn = false): HomeModule[] {
  const chips: HomeModule[] = ["spa"];
  if (hotelOn) chips.push("hotel");
  if (veterinaryOn) chips.push("veterinary");
  return chips;
}

export function servicesForHomeModule<T extends { category?: string | null }>(
  services: T[],
  module: HomeModule,
): T[] {
  if (module === "veterinary") return services.filter((service) => service.category === "veterinary");
  if (module === "hotel") return services.filter((service) => service.category === "hotel");
  return services.filter((service) => (service.category || "spa") === "spa");
}

export function homeModuleLabel(module: HomeModule): string {
  if (module === "hotel") return "Hotel";
  if (module === "veterinary") return "Veterinaria";
  return "Spa";
}
