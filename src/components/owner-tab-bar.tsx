import type { ComponentType } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { CalendarPlus, Home, ListChecks, PawPrint, UserRound } from "lucide-react";
import { activeOwnerTab, ownerTabs, type OwnerTabId } from "@/lib/owner-app";
import { cn } from "@/lib/utils";

const ICON: Record<OwnerTabId, ComponentType<{ className?: string }>> = {
  inicio: Home,
  mascotas: PawPrint,
  agendar: CalendarPlus,
  servicios: ListChecks,
  perfil: UserRound,
};

/** Barra inferior del dueño en celular y tablet. En computador queda el menú lateral. */
export function OwnerTabBar({ user }: { user: Parameters<typeof ownerTabs>[0] }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // La mascota elegida en Inicio se conserva al tocar Agendar.
  const pet = useRouterState({
    select: (s) => {
      const value = (s.location.search as { pet?: unknown }).pet;
      return typeof value === "string" ? value : undefined;
    },
  });
  const tabs = ownerTabs(user);
  if (!tabs.length) return null;
  const active = activeOwnerTab(pathname, user);

  return (
    <nav
      aria-label="Menú principal"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden"
    >
      <ul className="mx-auto flex max-w-lg items-end px-1 pt-1.5">
        {tabs.map((tab) => {
          const Icon = ICON[tab.id];
          const current = active === tab.id;
          const center = tab.id === "agendar";
          const keepPet = pet && (tab.id === "agendar" || tab.id === "inicio");
          return (
            <li key={tab.id} className="min-w-0 flex-1">
              <Link
                to={tab.to}
                {...(keepPet ? { search: { pet } } : {})}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "flex min-h-[3.25rem] flex-col items-center justify-end gap-1 rounded-xl pb-1 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  current || center ? "text-primary" : "text-muted-foreground",
                  current && "font-semibold",
                )}
              >
                {center ? (
                  <span className="-mt-8 grid h-[3.75rem] w-[3.75rem] place-items-center rounded-full border-4 border-background bg-primary text-primary-foreground">
                    <Icon className="h-6 w-6" aria-hidden />
                  </span>
                ) : (
                  <Icon className={cn("h-6 w-6", current && "fill-primary/15")} aria-hidden />
                )}
                <span className="max-w-full truncate">{tab.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
