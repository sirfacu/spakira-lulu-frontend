import { pageTitle } from "@/lib/page-title";
import { createFileRoute } from "@tanstack/react-router";
import { VetCarnetPrint } from "@/components/vet-carnet-print";
import { requirePathAccess } from "@/lib/route-access";

export const Route = createFileRoute("/_authenticated/panel/mascotas_/carnet-impreso/$petId")({
  beforeLoad: requirePathAccess("/panel/mascotas"),
  head: () => ({ meta: [{ title: pageTitle("Carné imprimible") }] }),
  component: function CarnetPrintPage() {
    const { petId } = Route.useParams();
    return <VetCarnetPrint petId={petId} />;
  },
});
