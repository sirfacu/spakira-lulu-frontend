import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";
import { canAccessHotel, homeForRole, hotelSections } from "@/lib/roles";

/** Layout Hotel: Ocupación / Habitaciones / Tarifas se renderizan en el Outlet. */
export const Route = createFileRoute("/_authenticated/panel/hotel")({
  beforeLoad: ({ context }) => {
    if (!canAccessHotel(context.user)) {
      throw redirect({ to: homeForRole(context.user?.role, context.user?.modules) });
    }
    if (!hotelSections(context.user).length) {
      throw redirect({ to: homeForRole(context.user?.role, context.user?.modules) });
    }
  },
  component: function HotelLayout() {
    return <Outlet />;
  },
});
