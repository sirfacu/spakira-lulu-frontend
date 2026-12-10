import { createFileRoute, redirect } from "@tanstack/react-router";
import { HotelHabitaciones } from "@/components/hotel-habitaciones";
import { canAccessHotel, homeForRole, hotelSections } from "@/lib/roles";

export const Route = createFileRoute("/_authenticated/panel/hotel/configuracion/habitaciones")({
  beforeLoad: ({ context }) => {
    if (!canAccessHotel(context.user)) {
      throw redirect({ to: homeForRole(context.user?.role, context.user?.modules) });
    }
    const allowed = hotelSections(context.user);
    if (!allowed.some((s) => s.id === "habitaciones")) {
      throw redirect({ to: "/panel/hotel" });
    }
  },
  component: function HotelConfigHabitacionesPage() {
    return <HotelHabitaciones />;
  },
});
