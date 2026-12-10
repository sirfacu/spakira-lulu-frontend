import { createFileRoute, redirect } from "@tanstack/react-router";

/** Legacy path → Configuración / Tarifas. */
export const Route = createFileRoute("/_authenticated/panel/hotel/tarifas")({
  beforeLoad: () => {
    throw redirect({ to: "/panel/hotel/configuracion/tarifas" });
  },
});
