import { createFileRoute } from "@tanstack/react-router";
import { VeterinaryHospitalization } from "@/components/veterinary-hospitalization";
import { veterinarySections } from "@/lib/roles";
import { redirectDenied } from "@/lib/route-access";

export const Route = createFileRoute("/_authenticated/panel/veterinaria/hospitalizacion")({
  beforeLoad: ({ context }) => {
    const allowed = veterinarySections(context.user);
    if (allowed.some((section) => section.id === "hospitalizacion")) return;
    const next = allowed[0];
    if (next) redirectDenied(context.user, next.path);
    redirectDenied(context.user);
  },
  component: function VeterinaryHospitalizacionPage() {
    return <VeterinaryHospitalization />;
  },
});
