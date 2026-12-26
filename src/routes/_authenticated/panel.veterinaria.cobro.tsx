import { createFileRoute } from "@tanstack/react-router";
import { VeterinaryCobro } from "@/components/veterinary-cobro";
import { veterinarySections } from "@/lib/roles";
import { redirectDenied } from "@/lib/route-access";

export const Route = createFileRoute("/_authenticated/panel/veterinaria/cobro")({
  beforeLoad: ({ context }) => {
    const allowed = veterinarySections(context.user);
    if (allowed.some((section) => section.id === "cobro")) return;
    const next = allowed[0];
    if (next) redirectDenied(context.user, next.path);
    redirectDenied(context.user);
  },
  component: function VeterinaryCobroPage() {
    return <VeterinaryCobro />;
  },
});
