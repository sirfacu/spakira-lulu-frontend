import { createFileRoute, redirect } from "@tanstack/react-router";
import { canAccessPath } from "@/lib/roles";
import { redirectDenied } from "@/lib/route-access";

export const Route = createFileRoute("/_authenticated/panel/veterinaria/cobro")({
  beforeLoad: ({ context }) => {
    if (canAccessPath(context.user?.role, "/panel/ventas", context.user?.modules)) {
      throw redirect({ to: "/panel/ventas" });
    }
    redirectDenied(context.user);
  },
  component: function VeterinariaCobroRedirect() {
    return null;
  },
});
