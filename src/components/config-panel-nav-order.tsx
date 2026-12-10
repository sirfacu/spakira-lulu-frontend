import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { GripVertical } from "lucide-react";
import {
  PANEL_NAV_LABELS,
  PANEL_NAV_MODULE_IDS,
  normalizePanelNavOrder,
  type PanelNavId,
} from "@/lib/panel-nav-order";
import { cn } from "@/lib/utils";
import { SectionCard } from "@/components/ui-kit";
import { ReorderList } from "@/components/reorder-list";
import { getBusinessSettings, patchBusinessSettings } from "@/lib/spa-queries";

/** Configuración → Inicio: orden del menú izquierdo del panel (tenant, solo admin). */
export function ConfigPanelNavOrder() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["business-settings"], queryFn: getBusinessSettings });
  const [order, setOrder] = useState<PanelNavId[]>(() => normalizePanelNavOrder(null));
  const hydrated = useRef(false);

  useEffect(() => {
    if (!q.data || hydrated.current) return;
    setOrder(normalizePanelNavOrder(q.data.panel_nav_order));
    hydrated.current = true;
  }, [q.data]);

  const rows = useMemo(() => order.map((id) => ({ id, label: PANEL_NAV_LABELS[id] })), [order]);

  const saveMut = useMutation({
    mutationFn: (next: PanelNavId[]) => patchBusinessSettings({ panel_nav_order: next }),
    onSuccess: async (data) => {
      toast.success("Orden del menú actualizado");
      setOrder(normalizePanelNavOrder(data.panel_nav_order));
      await qc.invalidateQueries({ queryKey: ["business-settings"] });
    },
    onError: (e: Error) => {
      toast.error(e.message);
      // Volver al último orden guardado en el servidor.
      setOrder(normalizePanelNavOrder(q.data?.panel_nav_order));
    },
  });

  return (
    <SectionCard title="Menú lateral del panel">
      <p className="mb-4 text-sm text-muted-foreground">
        Arrastrá el ícono para cambiar el orden del menú izquierdo (se guarda al soltar). Cada
        persona sigue viendo solo lo que le permite Roles y permisos. Veterinaria y Hotel se mueven
        como un bloque; sus opciones internas no cambian. El menú del rol Usuario (clientes) tiene
        orden fijo.
      </p>
      <ReorderList
        items={rows}
        disabled={q.isLoading || saveMut.isPending}
        className="overflow-hidden rounded-2xl border border-border bg-card divide-y divide-border/70"
        onReorder={(next) => {
          const ids = next.map((row) => row.id);
          setOrder(ids);
          saveMut.mutate(ids);
        }}
        renderItem={(item, { isDragging, dragHandleProps }) => {
          const isModule = (PANEL_NAV_MODULE_IDS as readonly string[]).includes(item.id);
          return (
            <div className={cn("flex items-center gap-1 px-2 py-2", isDragging && "opacity-60")}>
              <div
                {...dragHandleProps}
                className="grid h-9 w-9 shrink-0 cursor-grab place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-primary active:cursor-grabbing"
                aria-label={`Reordenar ${item.label}`}
                title="Arrastrar para reordenar"
              >
                <GripVertical className="h-4 w-4" />
              </div>
              <span className="min-w-0 flex-1 truncate px-2 text-sm font-medium text-foreground">
                {item.label}
              </span>
              {isModule ? (
                <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-xs text-muted-foreground">
                  Módulo
                </span>
              ) : null}
            </div>
          );
        }}
      />
    </SectionCard>
  );
}
