import { redirectDenied } from "@/lib/route-access";
import { createFileRoute } from "@tanstack/react-router";
import { HotelRutas } from "@/components/hotel-rutas";
import { canAccessRutas } from "@/lib/roles";

export const Route = createFileRoute("/_authenticated/panel/rutas")({
  beforeLoad: ({ context }) => {
    if (!canAccessRutas(context.user)) {
      redirectDenied(context.user);
    }
  },
  component: function RutasPage() {
    return <HotelRutas />;
  },
});
