import { createFileRoute } from "@tanstack/react-router";
import { VeterinaryServicesDraft } from "@/components/veterinary-services-draft";
import { normalizeRole, veterinarySections } from "@/lib/roles";
import { redirectDenied } from "@/lib/route-access";

export const Route = createFileRoute("/_authenticated/panel/veterinaria/servicios")({
  beforeLoad: ({ context }) => {
    const allowed = veterinarySections(context.user);
    if (
      context.user?.veterinary_enabled &&
      normalizeRole(context.user.role) === "admin" &&
      allowed.some((section) => section.id === "servicios")
    ) {
      return;
    }
    redirectDenied(context.user);
  },
  component: function VeterinaryServicios() {
    return <VeterinaryServicesDraft />;
  },
});
