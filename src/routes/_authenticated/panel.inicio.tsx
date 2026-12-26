import { createFileRoute } from "@tanstack/react-router";
import { OwnerHome } from "@/components/owner-home";
import { pageTitle } from "@/lib/page-title";
import { requirePathAccess } from "@/lib/route-access";

/** Inicio del dueño, centrado en la mascota. */
export const Route = createFileRoute("/_authenticated/panel/inicio")({
  beforeLoad: requirePathAccess("/panel/inicio"),
  validateSearch: (search: Record<string, unknown>) => ({
    ...(typeof search["pet"] === "string" ? { pet: search["pet"] } : {}),
  }),
  head: () => ({ meta: [{ title: pageTitle("Inicio") }] }),
  component: OwnerHome,
});
