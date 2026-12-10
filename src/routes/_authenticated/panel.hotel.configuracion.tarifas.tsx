import { createFileRoute, redirect } from "@tanstack/react-router";
import { HotelTarifas } from "@/components/hotel-tarifas";
import { canAccessHotel, homeForRole, hotelSections } from "@/lib/roles";

export const Route = createFileRoute("/_authenticated/panel/hotel/configuracion/tarifas")({
  beforeLoad: ({ context }) => {
    if (!canAccessHotel(context.user)) {
      throw redirect({ to: homeForRole(context.user?.role, context.user?.modules) });
    }
    const allowed = hotelSections(context.user);
    if (!allowed.some((s) => s.id === "tarifas")) {
      throw redirect({ to: "/panel/hotel" });
    }
  },
  component: function HotelConfigTarifasPage() {
    return <HotelTarifas />;
  },
});
