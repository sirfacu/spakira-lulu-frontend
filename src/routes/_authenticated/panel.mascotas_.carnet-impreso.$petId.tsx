import { createFileRoute } from "@tanstack/react-router";
import { VetCarnetPrint } from "@/components/vet-carnet-print";
import { requirePathAccess } from "@/lib/route-access";

export const Route = createFileRoute("/_authenticated/panel/mascotas_/carnet-impreso/$petId")({
  beforeLoad: requirePathAccess("/panel/mascotas"),
  head: () => ({ meta: [{ title: "Carné imprimible | Spa Kira" }] }),
  component: function CarnetPrintPage() {
    const { petId } = Route.useParams();
    return <VetCarnetPrint petId={petId} />;
  },
});
