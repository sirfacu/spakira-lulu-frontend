import { createFileRoute, redirect } from "@tanstack/react-router";

/** Ruta histórica: Rutas es menú de primer nivel (`/panel/rutas`). */
export const Route = createFileRoute("/_authenticated/panel/hotel/rutas")({
  beforeLoad: () => {
    throw redirect({ to: "/panel/rutas" });
  },
});
