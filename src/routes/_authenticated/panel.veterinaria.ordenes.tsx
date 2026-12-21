import { createFileRoute } from "@tanstack/react-router";
import { VeterinarySection } from "@/components/veterinary-section";
import { veterinarySections } from "@/lib/roles";
import { redirectDenied } from "@/lib/route-access";

export const Route = createFileRoute("/_authenticated/panel/veterinaria/ordenes")({
  beforeLoad: ({ context }) => {
    const allowed = veterinarySections(context.user);
    if (allowed.some((section) => section.id === "ordenes")) return;
    const next = allowed[0];
    if (next) redirectDenied(context.user, next.path);
    redirectDenied(context.user);
  },
  component: function VeterinaryOrdenes() {
    return <VeterinarySection seccion="ordenes" />;
  },
});
