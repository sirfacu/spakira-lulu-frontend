import { createFileRoute, redirect, useRouteContext } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { OwnerTimeline } from "@/components/owner-timeline";
import { homeForRole } from "@/lib/roles";
import {
  canAccessOwnerTimeline,
  ownerTimelineModules,
  showOwnerTimelineNav,
} from "@/lib/owner-timeline";

/** Portal dueño · timeline C "Mis servicios". Solo `cliente` con hotel y/o vet ON. */
export const Route = createFileRoute("/_authenticated/panel/mis-servicios")({
  beforeLoad: ({ context }) => {
    if (!canAccessOwnerTimeline(context.user) || !showOwnerTimelineNav(context.user)) {
      throw redirect({ to: homeForRole(context.user?.role, context.user?.modules) });
    }
  },
  component: function MisServiciosPage() {
    const { user } = useRouteContext({ from: "/_authenticated" });
    const modules = ownerTimelineModules(user);
    return (
      <AppShell title="Mis servicios" subtitle="Todo lo de tus mascotas · filtros por módulo">
        <OwnerTimeline modules={modules} />
      </AppShell>
    );
  },
});
