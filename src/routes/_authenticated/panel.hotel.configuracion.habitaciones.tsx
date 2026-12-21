import { createFileRoute } from "@tanstack/react-router";
import { HotelHabitaciones } from "@/components/hotel-habitaciones";
import { canAccessHotel, hotelSections } from "@/lib/roles";
import { redirectDenied } from "@/lib/route-access";

export const Route = createFileRoute("/_authenticated/panel/hotel/configuracion/habitaciones")({
  beforeLoad: ({ context }) => {
    if (!canAccessHotel(context.user)) {
      redirectDenied(context.user);
    }
    const allowed = hotelSections(context.user);
    if (!allowed.some((s) => s.id === "habitaciones")) {
      redirectDenied(context.user, "/panel/hotel");
    }
  },
  component: function HotelConfigHabitacionesPage() {
    return <HotelHabitaciones />;
  },
});
