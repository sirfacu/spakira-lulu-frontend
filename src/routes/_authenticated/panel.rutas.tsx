import { createFileRoute, redirect } from "@tanstack/react-router";
import { HotelRutas } from "@/components/hotel-rutas";
import { canAccessRutas, homeForRole } from "@/lib/roles";

export const Route = createFileRoute("/_authenticated/panel/rutas")({
  beforeLoad: ({ context }) => {
    if (!canAccessRutas(context.user)) {
      throw redirect({ to: homeForRole(context.user?.role, context.user?.modules) });
    }
  },
  component: function RutasPage() {
    return <HotelRutas />;
  },
});
