import { createFileRoute } from "@tanstack/react-router";
import { HotelRecepcion } from "@/components/hotel-recepcion";
import { canAccessHotel, hotelSections } from "@/lib/roles";
import { redirectDenied } from "@/lib/route-access";

export const Route = createFileRoute("/_authenticated/panel/hotel/recepcion")({
  beforeLoad: ({ context }) => {
    if (!canAccessHotel(context.user)) {
      redirectDenied(context.user);
    }
    const allowed = hotelSections(context.user);
    if (!allowed.some((s) => s.id === "recepcion")) {
      redirectDenied(context.user, "/panel/hotel");
    }
  },
  component: function HotelRecepcionPage() {
    return <HotelRecepcion />;
  },
});
