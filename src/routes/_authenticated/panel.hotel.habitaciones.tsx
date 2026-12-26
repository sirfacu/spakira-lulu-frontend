import { createFileRoute, redirect } from "@tanstack/react-router";

/** Legacy path → Configuración / Habitaciones. */
export const Route = createFileRoute("/_authenticated/panel/hotel/habitaciones")({
  beforeLoad: () => {
    throw redirect({ to: "/panel/hotel/configuracion/habitaciones" });
  },
});
