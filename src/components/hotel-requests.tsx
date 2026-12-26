import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api, resolveMediaUrl } from "@/lib/api";
import { requestDates } from "@/lib/hotel-requests";
import { hotelKindLabel } from "@/lib/owner-timeline";

type ReservationRequest = {
  reservation_id: string;
  service_kind: string;
  starts_on: string;
  ends_on: string;
  pet_name: string;
  pet_photo_url?: string | null;
  owner_name?: string | null;
  space_name: string;
};

/** Pedidos de clientes, de cualquier fecha, que recepción todavía no revisó. */
export function HotelRequests({ locationId }: { locationId: string }) {
  const qc = useQueryClient();
  const requests = useQuery({
    queryKey: ["hotel-reservation-requests", locationId],
    enabled: Boolean(locationId),
    refetchInterval: 60_000,
    queryFn: () =>
      api<{ items: ReservationRequest[] }>(
        `/hotel/reservation-requests?location_id=${encodeURIComponent(locationId)}`,
      ),
  });

  const answer = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "confirm" | "cancel" }) =>
      api(`/hotel/reservations/${encodeURIComponent(id)}/${action}`, { method: "POST", body: {} }),
    onSuccess: (_data, { action }) =>
      toast.success(
        action === "confirm"
          ? "Reserva confirmada. Le avisamos al dueño."
          : "Pedido rechazado. Se liberó el cupo y le avisamos al dueño.",
      ),
    onError: (error: Error) => toast.error(error.message),
    onSettled: async () => {
      await qc.invalidateQueries({ queryKey: ["hotel-reservation-requests"] });
      await qc.invalidateQueries({ queryKey: ["hotel-occupancy"] });
    },
  });

  if (requests.isError) {
    return (
      <p className="mb-4 text-sm text-destructive" role="alert">
        No pudimos cargar los pedidos por confirmar. Actualizá la página.
      </p>
    );
  }
  const items = requests.data?.items ?? [];
  if (!items.length) return null;

  return (
    <section className="card-soft mb-4 p-4" aria-labelledby="hotel-requests-title">
      <h2 id="hotel-requests-title" className="font-display text-lg font-semibold text-primary">
        Pedidos por confirmar ({items.length})
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Revisá el carné de vacunas y los requisitos antes de confirmar. El cupo ya está apartado.
      </p>
      <ul className="mt-3 grid gap-2">
        {items.map((item) => (
          <li
            key={item.reservation_id}
            className="flex flex-wrap items-center gap-3 rounded-xl bg-secondary/60 px-3 py-3 text-sm"
          >
            <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-muted">
              {item.pet_photo_url ? (
                <img
                  src={resolveMediaUrl(item.pet_photo_url)}
                  alt=""
                  className="h-full w-full object-cover"
                />
              ) : null}
            </div>
            <div className="min-w-0 flex-1 basis-44">
              <p className="font-semibold">{item.pet_name}</p>
              <p className="text-muted-foreground">Dueño: {item.owner_name?.trim() || "—"}</p>
              <p>
                {hotelKindLabel(item.service_kind)}, {requestDates(item.starts_on, item.ends_on)}
              </p>
              <p className="text-muted-foreground">Habitación: {item.space_name}</p>
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                className="rounded-xl"
                disabled={answer.isPending}
                aria-label={`Confirmar la reserva de ${item.pet_name}`}
                onClick={() => answer.mutate({ id: item.reservation_id, action: "confirm" })}
              >
                Confirmar
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="rounded-xl text-destructive"
                disabled={answer.isPending}
                aria-label={`Rechazar el pedido de ${item.pet_name}`}
                onClick={() => {
                  if (
                    window.confirm(`¿Rechazar el pedido de ${item.pet_name}? Se libera el cupo.`)
                  ) {
                    answer.mutate({ id: item.reservation_id, action: "cancel" });
                  }
                }}
              >
                Rechazar
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
