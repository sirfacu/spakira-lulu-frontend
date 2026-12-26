import { loadErrorMessage } from "@/lib/load-error";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouteContext } from "@tanstack/react-router";
import { toast } from "sonner";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Empty } from "@/components/ui-kit";
import { api } from "@/lib/api";
import { paymentMethodsQuery } from "@/lib/spa-queries";
import { getLocations } from "@/lib/spa-queries";
import { pickWorkingLocation, readWorkingLocationId } from "@/lib/working-location";

type Charge = {
  id: string;
  description: string;
  amount: number;
  pet_id: string;
  pet_name: string;
};

type Catalog = {
  services: { id: string; name: string; price: number }[];
  presentations: { id: string; name: string; price: number }[];
  pets: { id: string; name: string }[];
};

export function VeterinaryCobro() {
  const { user } = useRouteContext({ from: "/_authenticated" });
  const isAdmin = user?.role === "admin";
  const qc = useQueryClient();
  const locationsQ = useQuery({ queryKey: ["locations"], queryFn: getLocations });
  const locations = (locationsQ.data?.items ?? []).filter((x) => x.active);
  const [locationId, setLocationId] = useState("");
  useEffect(() => {
    if (locationId) return;
    const working = pickWorkingLocation(locations, readWorkingLocationId());
    const next = working?.id || locations[0]?.id || "";
    if (next) setLocationId(next);
  }, [locations, locationId]);
  const chargesQ = useQuery({
    queryKey: ["vet-charges-pendiente", locationId],
    enabled: Boolean(locationId),
    queryFn: () =>
      api<{ items: Charge[] }>(
        `/veterinary/charges?status=pendiente&location_id=${encodeURIComponent(locationId)}`,
      ),
  });
  const catalogQ = useQuery({
    queryKey: ["veterinary", "charge-catalog"],
    queryFn: () => api<Catalog>("/veterinary/charge-catalog"),
  });
  const methodsQ = useQuery(paymentMethodsQuery);
  const methods = methodsQ.data ?? [];
  const [paymentMethod, setPaymentMethod] = useState("efectivo");
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [editAmount, setEditAmount] = useState<Record<string, string>>({});
  const [petId, setPetId] = useState("");
  const [concept, setConcept] = useState("");
  const [live, setLive] = useState("");
  const items = chargesQ.data?.items ?? [];

  const checkout = useMutation({
    mutationFn: () =>
      api("/veterinary/checkout", {
        method: "POST",
        body: {
          location_id: locationId,
          payment_method: paymentMethod,
          charge_ids: Object.entries(selected)
            .filter(([, on]) => on)
            .map(([id]) => id),
        },
      }),
    onSuccess: async () => {
      setSelected({});
      setLive("Cobro registrado.");
      toast.success("Cobro registrado");
      await qc.invalidateQueries({ queryKey: ["vet-charges-pendiente"] });
    },
    onError: (error: Error) => {
      setLive(error.message);
      toast.error(error.message);
    },
  });
  const patchAmount = useMutation({
    mutationFn: ({ id, amount }: { id: string; amount: number }) =>
      api(`/veterinary/charges/${id}`, { method: "PATCH", body: { amount } }),
    onSuccess: async () => {
      toast.success("Valor actualizado");
      await qc.invalidateQueries({ queryKey: ["vet-charges-pendiente"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const voidCharge = useMutation({
    mutationFn: (id: string) => api(`/veterinary/charges/${id}/anular`, { method: "POST" }),
    onSuccess: async () => {
      toast.success("Cargo quitado");
      await qc.invalidateQueries({ queryKey: ["vet-charges-pendiente"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const addCharge = useMutation({
    mutationFn: () => {
      const [kind, id] = concept.split(":");
      return api("/veterinary/charges", {
        method: "POST",
        body: {
          pet_id: petId,
          location_id: locationId,
          service_id: kind === "service" ? id : undefined,
          inventory_item_id: kind === "item" ? id : undefined,
        },
      });
    },
    onSuccess: async () => {
      setConcept("");
      toast.success("Concepto agregado");
      await qc.invalidateQueries({ queryKey: ["vet-charges-pendiente"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <AppShell
      title="Cobro"
      subtitle="Cargos pendientes de consulta, examen e internación. El valor lo toma el catálogo."
    >
      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="cobro-sede">Sede</Label>
          <select
            id="cobro-sede"
            className="mt-1 h-11 w-full rounded-xl border border-input bg-transparent px-3 text-sm"
            value={locationId}
            onChange={(event) => setLocationId(event.target.value)}
          >
            {locations.map((loc) => (
              <option key={loc.id} value={loc.id}>
                {loc.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="cobro-medio">Medio de pago</Label>
          <select
            id="cobro-medio"
            className="mt-1 h-11 w-full rounded-xl border border-input bg-transparent px-3 text-sm"
            value={paymentMethod}
            onChange={(event) => setPaymentMethod(event.target.value)}
          >
            {(methods.length ? methods : [{ code: "efectivo", label: "Efectivo" }]).map((method) => (
              <option key={method.code} value={method.code}>
                {method.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <section className="card-soft mb-4 space-y-3 p-5">
        <h2 className="font-display text-lg font-semibold text-primary">Cargos pendientes</h2>
        {chargesQ.isError ? (
          <Empty message={loadErrorMessage(chargesQ.error)} />
        ) : chargesQ.isPending ? (
          <p className="text-sm text-muted-foreground">Cargando cargos.</p>
        ) : items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sin cargos pendientes en esta sede.</p>
        ) : (
          <ul className="grid gap-3">
            {items.map((charge) => (
              <li key={charge.id} className="rounded-2xl bg-secondary/60 p-4">
                <label className="flex items-start gap-3 text-sm">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={Boolean(selected[charge.id])}
                    onChange={(event) =>
                      setSelected((prev) => ({ ...prev, [charge.id]: event.target.checked }))
                    }
                  />
                  <span>
                    <span className="font-medium text-foreground">{charge.pet_name}</span>
                    <span className="mt-0.5 block text-muted-foreground">
                      {charge.description} · ${charge.amount.toLocaleString("es-CO")}
                    </span>
                  </span>
                </label>
                <div className="mt-3 flex flex-wrap items-end gap-2">
                  {isAdmin ? (
                    <>
                      <div>
                        <Label htmlFor={`amount-${charge.id}`}>Valor</Label>
                        <Input
                          id={`amount-${charge.id}`}
                          className="mt-1 h-10 w-32 rounded-xl"
                          inputMode="decimal"
                          value={editAmount[charge.id] ?? String(charge.amount)}
                          onChange={(event) =>
                            setEditAmount((prev) => ({ ...prev, [charge.id]: event.target.value }))
                          }
                        />
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        className="rounded-xl"
                        disabled={patchAmount.isPending}
                        onClick={() =>
                          patchAmount.mutate({
                            id: charge.id,
                            amount: Number(editAmount[charge.id] ?? charge.amount),
                          })
                        }
                      >
                        Guardar valor
                      </Button>
                    </>
                  ) : null}
                  <Button
                    type="button"
                    variant="outline"
                    className="rounded-xl"
                    disabled={voidCharge.isPending}
                    onClick={() => {
                      if (window.confirm("¿Quitar este cargo pendiente?")) voidCharge.mutate(charge.id);
                    }}
                  >
                    Quitar cargo
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <Button
          type="button"
          className="rounded-xl"
          disabled={checkout.isPending || !Object.values(selected).some(Boolean)}
          onClick={() => {
            if (window.confirm("¿Cobrar los cargos seleccionados?")) checkout.mutate();
          }}
        >
          Cobrar seleccionados
        </Button>
        {checkout.isError ? (
          <p className="text-sm text-rose-600" role="alert">
            {(checkout.error as Error).message}
          </p>
        ) : null}
      </section>

      <section className="card-soft space-y-3 p-5">
        <h2 className="font-display text-lg font-semibold text-primary">Agregar concepto</h2>
        <p className="text-sm text-muted-foreground">
          Solo un servicio o una presentación que ya existe, con su precio.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="cobro-pet">Mascota</Label>
            <select
              id="cobro-pet"
              className="mt-1 h-11 w-full rounded-xl border border-input bg-transparent px-3 text-sm"
              value={petId}
              onChange={(event) => setPetId(event.target.value)}
            >
              <option value="">Elegí la mascota</option>
              {(catalogQ.data?.pets ?? []).map((pet) => (
                <option key={pet.id} value={pet.id}>
                  {pet.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="cobro-concept">Concepto</Label>
            <select
              id="cobro-concept"
              className="mt-1 h-11 w-full rounded-xl border border-input bg-transparent px-3 text-sm"
              value={concept}
              onChange={(event) => setConcept(event.target.value)}
            >
              <option value="">Elegí el concepto</option>
              {(catalogQ.data?.services ?? []).map((row) => (
                <option key={row.id} value={`service:${row.id}`}>
                  {row.name} · ${row.price.toLocaleString("es-CO")}
                </option>
              ))}
              {(catalogQ.data?.presentations ?? []).map((row) => (
                <option key={row.id} value={`item:${row.id}`}>
                  {row.name} · ${row.price.toLocaleString("es-CO")}
                </option>
              ))}
            </select>
          </div>
        </div>
        <Button
          type="button"
          className="rounded-xl"
          disabled={addCharge.isPending || !petId || !concept || !locationId}
          onClick={() => addCharge.mutate()}
        >
          Agregar cargo
        </Button>
      </section>
      <p className="sr-only" aria-live="polite">
        {live}
      </p>
    </AppShell>
  );
}
