import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { EmailTemplatesPanel } from "@/components/config-email-panels";
import { normalizeRole, veterinarySections } from "@/lib/roles";
import { redirectDenied } from "@/lib/route-access";

export const Route = createFileRoute("/_authenticated/panel/veterinaria/plantillas")({
  beforeLoad: ({ context }) => {
    const role = normalizeRole(context.user?.role);
    if (role !== "admin") {
      const allowed = veterinarySections(context.user);
      const next = allowed[0];
      if (next) redirectDenied(context.user, next.path);
      redirectDenied(context.user);
    }
  },
  component: function VeterinaryPlantillasPage() {
    return (
      <AppShell
        title="Plantillas correo"
        subtitle="Ingreso, egreso, cuidados y resumen de ronda (módulo veterinaria)."
      >
        <div className="rounded-xl border border-border bg-card p-4">
          <EmailTemplatesPanel
            module="veterinary"
            allowCreate={false}
            intro="Mismo editor que Configuración → Correos. El menú lateral permanece visible."
          />
        </div>
      </AppShell>
    );
  },
});
