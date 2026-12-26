import { useState, useSyncExternalStore } from "react";
import { Smartphone } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  currentInstallOption,
  promptInstall,
  subscribeInstall,
  type InstallOption,
} from "@/lib/pwa-install";

const STEPS: Record<"ios" | "android", string[]> = {
  ios: [
    "Abrir el menú Compartir del navegador.",
    "Elegir «Agregar a inicio».",
    "Confirmar con «Agregar».",
  ],
  android: [
    "Abrir el menú del navegador (⋮).",
    "Elegir «Instalar app» o «Agregar a la pantalla principal».",
    "Confirmar la instalación.",
  ],
};

/** Opción del menú para instalar la app. Solo aparece en celular y si no está instalada. */
export function PwaInstallItem() {
  const option = useSyncExternalStore<InstallOption>(
    subscribeInstall,
    currentInstallOption,
    () => "none",
  );
  const [open, setOpen] = useState(false);

  if (option === "none") return null;
  const steps = STEPS[option === "ios" ? "ios" : "android"];

  return (
    <div className="shrink-0 px-3 pb-1">
      <button
        type="button"
        onClick={() => (option === "prompt" ? void promptInstall() : setOpen(true))}
        className="group flex min-h-11 w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium text-sidebar-foreground transition-all duration-200 hover:translate-x-0.5 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
      >
        <Smartphone className="h-[18px] w-[18px] shrink-0" aria-hidden />
        <span className="truncate">Instalar Spa Kira</span>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Instalar Spa Kira</DialogTitle>
            <DialogDescription>
              Queda un ícono en la pantalla de inicio y se abre como una app.
            </DialogDescription>
          </DialogHeader>
          <ol className="list-decimal space-y-2 pl-5 text-sm">
            {steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </DialogContent>
      </Dialog>
    </div>
  );
}
