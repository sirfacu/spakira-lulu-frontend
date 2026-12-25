import { createFileRoute, redirect } from "@tanstack/react-router";

/** Servicios de veterinaria viven en el menú global Servicios. */
export const Route = createFileRoute("/_authenticated/panel/veterinaria/servicios")({
  beforeLoad: () => {
    throw redirect({ to: "/panel/precios" });
  },
});
