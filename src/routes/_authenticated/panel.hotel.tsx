import { Outlet, createFileRoute } from "@tanstack/react-router";
import { canAccessHotel, hotelSections } from "@/lib/roles";
import { redirectDenied } from "@/lib/route-access";

/** Layout Hotel: Ocupación / Habitaciones / Tarifas se renderizan en el Outlet. */
export const Route = createFileRoute("/_authenticated/panel/hotel")({
  beforeLoad: ({ context }) => {
    if (!canAccessHotel(context.user)) {
      redirectDenied(context.user);
    }
    if (!hotelSections(context.user).length) {
      redirectDenied(context.user);
    }
  },
  component: function HotelLayout() {
    return <Outlet />;
  },
});
