import { pageTitle } from "@/lib/page-title";
import { useEffect, useRef } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { SectionCard, Empty } from "@/components/ui-kit";
import { requirePathAccess } from "@/lib/route-access";
import { AYUDA_PATH, HELP_FLUJOS } from "@/lib/help-flujos";

export const Route = createFileRoute("/_authenticated/panel/ayuda")({
  beforeLoad: requirePathAccess(AYUDA_PATH),
  head: () => ({
    meta: [
      { title: pageTitle("Ayuda") },
      {
        name: "description",
        content: "Guías operativas del panel: hotel, rutas, tarifas y portal del dueño.",
      },
    ],
  }),
  component: AyudaIndex,
});

function AyudaIndex() {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <AppShell title="Ayuda" subtitle="Flujos del panel (guías estáticas)">
      <div className="space-y-6">
        <p ref={headingRef} tabIndex={-1} className="sr-only">
          Índice de ayuda
        </p>
        <SectionCard title="Flujos">
          {HELP_FLUJOS.length === 0 ? (
            <Empty message="Todavía no hay documentos de ayuda." />
          ) : (
            <nav aria-label="Índice de ayuda">
              <ul className="divide-y divide-border">
                {HELP_FLUJOS.map((f) => (
                  <li key={f.slug}>
                    <Link
                      to="/panel/ayuda/$slug"
                      params={{ slug: f.slug }}
                      className="flex min-h-11 flex-col gap-0.5 py-3 outline-none transition-colors hover:text-primary focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                    >
                      <span className="text-sm font-medium text-foreground">{f.title}</span>
                      <span className="text-xs text-muted-foreground">{f.summary}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </SectionCard>
      </div>
    </AppShell>
  );
}
