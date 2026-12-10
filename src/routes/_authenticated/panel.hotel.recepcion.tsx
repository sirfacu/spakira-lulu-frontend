import { createFileRoute, redirect } from "@tanstack/react-router";
import { HotelRecepcion } from "@/components/hotel-recepcion";
import { canAccessHotel, homeForRole, hotelSections } from "@/lib/roles";

export const Route = createFileRoute("/_authenticated/panel/hotel/recepcion")({
  beforeLoad: ({ context }) => {
    if (!canAccessHotel(context.user)) {
      throw redirect({ to: homeForRole(context.user?.role, context.user?.modules) });
    }
    const allowed = hotelSections(context.user);
    if (!allowed.some((s) => s.id === "recepcion")) {
      throw redirect({ to: "/panel/hotel" });
    }
  },
  component: function HotelRecepcionPage() {
    return <HotelRecepcion />;
  },
});
