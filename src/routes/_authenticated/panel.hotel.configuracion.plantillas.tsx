import { createFileRoute } from "@tanstack/react-router";
import { HotelPlantillas } from "@/components/hotel-plantillas";
import { canAccessHotel, hotelSections, normalizeRole } from "@/lib/roles";
import { redirectDenied } from "@/lib/route-access";

export const Route = createFileRoute("/_authenticated/panel/hotel/configuracion/plantillas")({
  beforeLoad: ({ context }) => {
    if (!canAccessHotel(context.user)) {
      redirectDenied(context.user);
    }
    if (normalizeRole(context.user?.role) !== "admin") {
      redirectDenied(context.user, "/panel/hotel");
    }
    const allowed = hotelSections(context.user);
    if (!allowed.some((s) => s.id === "plantillas")) {
      redirectDenied(context.user, "/panel/hotel");
    }
  },
  component: function HotelConfigPlantillasPage() {
    return <HotelPlantillas />;
  },
});
