import { createFileRoute, redirect } from "@tanstack/react-router";

/** ~~Hoy~~ como ítem de menú: redirige a Ocupación (layout B). */
export const Route = createFileRoute("/_authenticated/panel/hotel/hoy")({
  beforeLoad: () => {
    throw redirect({ to: "/panel/hotel" });
  },
  component: function HotelHoyRedirect() {
    return null;
  },
});
