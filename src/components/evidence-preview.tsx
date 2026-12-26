import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { EvidenceView } from "@/lib/api";

/** Botón que muestra el comprobante privado aquí mismo, sin abrir otra pestaña. */
export function EvidencePreview({
  label,
  load,
}: {
  label: string;
  load: () => Promise<EvidenceView | null>;
}) {
  const [view, setView] = useState<EvidenceView | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!view) return;
    return () => URL.revokeObjectURL(view.url);
  }, [view]);

  const toggle = async () => {
    if (view) {
      setView(null);
      return;
    }
    setBusy(true);
    try {
      setView(await load());
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo abrir el comprobante");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="outline"
        className="rounded-xl"
        aria-expanded={Boolean(view)}
        disabled={busy}
        onClick={() => void toggle()}
      >
        {busy ? "Abriendo…" : view ? "Ocultar comprobante" : label}
      </Button>
      {view ? (
        view.isPdf ? (
          <a className="block text-sm text-primary underline" href={view.url} download="comprobante.pdf">
            Descargar comprobante (PDF)
          </a>
        ) : (
          <img
            src={view.url}
            alt="Comprobante de pago"
            className="max-h-80 w-full rounded-xl border border-border object-contain"
          />
        )
      ) : null}
    </div>
  );
}
