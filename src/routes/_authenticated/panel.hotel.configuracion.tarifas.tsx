import { createFileRoute } from "@tanstack/react-router";
import { HotelTarifas } from "@/components/hotel-tarifas";
import { canAccessHotel, hotelSections } from "@/lib/roles";
import { redirectDenied } from "@/lib/route-access";

export const Route = createFileRoute("/_authenticated/panel/hotel/configuracion/tarifas")({
  beforeLoad: ({ context }) => {
    if (!canAccessHotel(context.user)) {
      redirectDenied(context.user);
    }
    const allowed = hotelSections(context.user);
    if (!allowed.some((s) => s.id === "tarifas")) {
      redirectDenied(context.user, "/panel/hotel");
    }
  },
  component: function HotelConfigTarifasPage() {
    return <HotelTarifas />;
  },
});
