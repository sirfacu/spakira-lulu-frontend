import { loadErrorMessage } from "@/lib/load-error";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/ui-kit";
import { api } from "@/lib/api";
import { time } from "@/lib/format";

type Order = {
  id: string;
  exam_name: string;
  status: string;
  scheduled_at: string | null;
  pet_name: string;
};

const STATUS: Record<string, string> = {
  ordenado: "Ordenado",
  agendado: "Agendado",
  terminado: "Terminado",
};

export function VeterinaryOrders() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["veterinary", "ordenes"],
    queryFn: () => api<{ items: Order[] }>("/veterinary/orders"),
  });
  const finish = useMutation({
    mutationFn: (id: string) => api(`/veterinary/exams/${id}/finish`, { method: "POST" }),
    onSuccess: async () => {
      toast.success("Examen terminado");
      await qc.invalidateQueries({ queryKey: ["veterinary", "ordenes"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const items = query.data?.items ?? [];
  return (
    <AppShell title="Órdenes" subtitle="Exámenes pedidos en consulta. Terminarlos es un acto clínico y no crea otro cargo.">
      {query.isError ? (
        <Empty message={loadErrorMessage(query.error)} />
      ) : query.isPending ? (
        <Empty message="Cargando." />
      ) : items.length === 0 ? (
        <Empty message="Todavía no hay órdenes de examen." />
      ) : (
        <ul className="grid gap-3">
          {items.map((item) => (
            <li key={item.id} className="card-soft flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="font-semibold text-foreground">{item.exam_name}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {item.pet_name}
                  {item.scheduled_at ? ` · ${time(item.scheduled_at)}` : " · sin hora"}
                  {` · ${STATUS[item.status] || item.status}`}
                </p>
              </div>
              {item.status !== "terminado" ? (
                <Button
                  type="button"
                  className="rounded-xl"
                  disabled={finish.isPending}
                  onClick={() => finish.mutate(item.id)}
                >
                  Terminar examen
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </AppShell>
  );
}
