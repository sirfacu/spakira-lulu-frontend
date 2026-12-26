import { useNavigate } from "@tanstack/react-router";
import { LogOut, Settings } from "lucide-react";
import { PwaInstallItem } from "@/components/pwa-install-item";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { logout } from "@/lib/api";

/** Opciones del dueño en celular: instalar la app y cerrar sesión. En computador, menú lateral. */
export function OwnerAccountMenu() {
  const navigate = useNavigate();
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Opciones"
          className="grid h-11 w-11 place-items-center rounded-xl border border-border bg-card text-muted-foreground shadow-soft lg:hidden"
        >
          <Settings className="h-4 w-4" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 rounded-2xl border-border/70 px-0 py-2">
        <PwaInstallItem />
        <div className="px-3">
          <button
            type="button"
            onClick={() => {
              logout();
              void navigate({ to: "/home" });
            }}
            className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium text-destructive hover:bg-destructive/10"
          >
            <LogOut className="h-[18px] w-[18px] shrink-0" aria-hidden />
            Cerrar sesión
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
