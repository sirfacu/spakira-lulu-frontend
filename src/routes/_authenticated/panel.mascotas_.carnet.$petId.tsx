import { pageTitle } from "@/lib/page-title";
import { createFileRoute } from "@tanstack/react-router";
import { VetCarnet } from "@/components/vet-carnet";
import { requirePathAccess } from "@/lib/route-access";

// `mascotas_` evita anidar bajo /panel/mascotas (esa pantalla no renderiza <Outlet/>); la URL es
// /panel/mascotas/carnet/:petId y hereda el acceso de la pestaña Mascotas.
export const Route = createFileRoute("/_authenticated/panel/mascotas_/carnet/$petId")({
  beforeLoad: requirePathAccess("/panel/mascotas"),
  head: () => ({ meta: [{ title: pageTitle("Carné de vacunas") }] }),
  component: function CarnetPage() {
    const { petId } = Route.useParams();
    return <VetCarnet petId={petId} />;
  },
});
