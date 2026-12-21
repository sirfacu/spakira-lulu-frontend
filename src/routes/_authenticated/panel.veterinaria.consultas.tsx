import { createFileRoute } from "@tanstack/react-router";
import { VeterinaryConsults } from "@/components/veterinary-consult";
import { veterinarySections } from "@/lib/roles";
import { redirectDenied } from "@/lib/route-access";

export const Route = createFileRoute("/_authenticated/panel/veterinaria/consultas")({
  beforeLoad: ({ context }) => {
    const allowed = veterinarySections(context.user);
    if (allowed.some((section) => section.id === "consultas")) return;
    const next = allowed[0];
    if (next) redirectDenied(context.user, next.path);
    redirectDenied(context.user);
  },
  component: function VeterinaryConsultas() {
    return <VeterinaryConsults />;
  },
});
