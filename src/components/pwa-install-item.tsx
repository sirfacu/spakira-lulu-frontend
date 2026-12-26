import { useState, useSyncExternalStore } from "react";
import { Smartphone, X } from "lucide-react";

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

const DISMISSED_KEY = "spakira:install-card-dismissed";

function useInstall() {
  const option = useSyncExternalStore<InstallOption>(
    subscribeInstall,
    currentInstallOption,
    () => "none",
  );
  const [open, setOpen] = useState(false);

  const start = () => (option === "prompt" ? void promptInstall() : setOpen(true));
  return { option, open, setOpen, start };
}

/** Aviso en el inicio del dueño. Al cerrarlo no vuelve; la opción sigue en el menú. */
export function PwaInstallCard() {
  const { option, open, setOpen, start } = useInstall();
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(DISMISSED_KEY) === "1";
    } catch {
      return false;
    }
  });

  if (option === "none" || dismissed) return null;

  return (
    <div className="mt-4 flex items-center gap-1 rounded-2xl bg-blush pr-1">
      <button
        type="button"
        onClick={start}
        className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-2xl px-4 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Smartphone className="h-5 w-5 shrink-0 text-primary" aria-hidden />
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-primary">Instalar Spa Kira</span>
          <span className="block text-sm text-muted-foreground">
            Queda en la pantalla de inicio de tu celular.
          </span>
        </span>
      </button>
      <button
        type="button"
        aria-label="Cerrar aviso de instalación"
        onClick={() => {
          setDismissed(true);
          try {
            localStorage.setItem(DISMISSED_KEY, "1");
          } catch {
            // Sin almacenamiento, el aviso vuelve en la próxima visita.
          }
        }}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
      <InstallSteps option={option} open={open} onOpenChange={setOpen} />
    </div>
  );
}

/** Opción del menú para instalar la app. Solo aparece en celular y si no está instalada. */
export function PwaInstallItem() {
  const { option, open, setOpen, start } = useInstall();

  if (option === "none") return null;

  return (
    <div className="shrink-0 px-3 pb-1">
      <button
        type="button"
        onClick={start}
        className="group flex min-h-11 w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium text-sidebar-foreground transition-all duration-200 hover:translate-x-0.5 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
      >
        <Smartphone className="h-[18px] w-[18px] shrink-0" aria-hidden />
        <span className="truncate">Instalar Spa Kira</span>
      </button>
      <InstallSteps option={option} open={open} onOpenChange={setOpen} />
    </div>
  );
}

function InstallSteps({
  option,
  open,
  onOpenChange,
}: {
  option: InstallOption;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const steps = STEPS[option === "ios" ? "ios" : "android"];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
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
  );
}
