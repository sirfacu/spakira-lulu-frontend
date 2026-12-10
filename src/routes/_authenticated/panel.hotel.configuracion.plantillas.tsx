import { createFileRoute, redirect } from "@tanstack/react-router";
import { HotelPlantillas } from "@/components/hotel-plantillas";
import { canAccessHotel, homeForRole, hotelSections, normalizeRole } from "@/lib/roles";

export const Route = createFileRoute("/_authenticated/panel/hotel/configuracion/plantillas")({
  beforeLoad: ({ context }) => {
    if (!canAccessHotel(context.user)) {
      throw redirect({ to: homeForRole(context.user?.role, context.user?.modules) });
    }
    if (normalizeRole(context.user?.role) !== "admin") {
      throw redirect({ to: "/panel/hotel" });
    }
    const allowed = hotelSections(context.user);
    if (!allowed.some((s) => s.id === "plantillas")) {
      throw redirect({ to: "/panel/hotel" });
    }
  },
  component: function HotelConfigPlantillasPage() {
    return <HotelPlantillas />;
  },
});
