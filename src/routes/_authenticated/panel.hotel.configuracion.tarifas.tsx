import { createFileRoute, redirect } from "@tanstack/react-router";

/** Tarifas de hotel viven en Servicios. */
export const Route = createFileRoute("/_authenticated/panel/hotel/configuracion/tarifas")({
  beforeLoad: () => {
    throw redirect({ to: "/panel/precios" });
  },
});
