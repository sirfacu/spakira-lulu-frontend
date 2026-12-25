import { createFileRoute, redirect } from "@tanstack/react-router";

/** Legacy path → Servicios. */
export const Route = createFileRoute("/_authenticated/panel/hotel/tarifas")({
  beforeLoad: () => {
    throw redirect({ to: "/panel/precios" });
  },
});
