import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { api, resolveMediaUrl } from "@/lib/api";
import { IMAGING, SURGERIES, VET_HOME_GROUPS } from "@/lib/veterinary-catalog";

export type VetDraftSection = "cirugias" | "examenes" | "vacunas";

type ServiceRow = {
  id: string;
  name: string;
  description?: string | null | undefined;
  image_url?: string | null | undefined;
  price?: number | null | undefined;
  price_min?: number | null | undefined;
  price_max?: number | null | undefined;
  price_note?: string | null | undefined;
  duration_min?: number | null | undefined;
  is_public?: boolean | undefined;
  enabled?: boolean | undefined;
  publish_at?: string | null | undefined;
  sort_order?: number | null | undefined;
};

type Draft = { on: boolean; price: string; id?: string | undefined };

function amount(value: string) {
  const cleaned = value.trim().replace(/\./g, "").replace(",", ".");
  if (!cleaned) return 0;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function serviceBody(
  row: ServiceRow | undefined,
  patch: { name: string } & { [K in keyof ServiceRow]?: ServiceRow[K] | undefined },
) {
  return {
    id: patch.id ?? row?.id,
    name: patch.name,
    description: patch.description ?? row?.description ?? null,
    category: "veterinary",
    is_public: patch.is_public ?? row?.is_public ?? false,
    enabled: patch.enabled ?? row?.enabled ?? true,
    image_url: patch.image_url !== undefined ? patch.image_url : (row?.image_url ?? null),
    price: patch.price ?? row?.price ?? 0,
    price_min: patch.price_min ?? row?.price_min ?? null,
    price_max: patch.price_max ?? row?.price_max ?? null,
    price_note: patch.price_note ?? row?.price_note ?? null,
    duration_min: patch.duration_min ?? row?.duration_min ?? 60,
    publish_at: patch.publish_at ?? row?.publish_at ?? null,
    sort_order: patch.sort_order ?? row?.sort_order ?? 0,
    activities: [],
    uses_medicated: false,
    uses_colorimetry: false,
  };
}

function GroupWindow({
  title,
  names,
  service,
  rows,
  onSaveImage,
}: {
  title: (typeof VET_HOME_GROUPS)[number];
  names: readonly string[];
  service?: ServiceRow | undefined;
  rows?: ServiceRow[] | undefined;
  onSaveImage: (imageUrl: string) => void;
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [image, setImage] = useState(service?.image_url ?? "");
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const prices = useRef<Record<string, string>>({});
  const ids = useRef<Record<string, string>>({});
  const hydrated = useRef(false);
  useEffect(() => {
    setImage(service?.image_url ?? "");
  }, [service?.image_url]);
  const persist = useMutation({
    mutationFn: (input: { name: string; price: string; id?: string | undefined; enabled: boolean }) => {
      const row = rows?.find((item) => item.name === input.name);
      return api<ServiceRow>("/services", {
        method: "PUT",
        body: serviceBody(row, {
          id: input.id ?? row?.id,
          name: input.name,
          price: amount(input.price),
          enabled: input.enabled,
          is_public: row?.is_public ?? false,
        }),
      });
    },
    onSuccess: async (saved, input) => {
      ids.current[input.name] = saved.id;
      const typed = prices.current[input.name];
      if (typed !== undefined && amount(typed) !== amount(input.price)) {
        persist.mutate({ name: input.name, price: typed, id: saved.id, enabled: input.enabled });
        return;
      }
      await qc.invalidateQueries({ queryKey: ["services", "veterinary-groups"] });
      await qc.invalidateQueries({ queryKey: ["services"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
  useEffect(() => {
    if (!rows) return;
    const saving = persist.isPending;
    setDrafts((current) => {
      const next: Record<string, Draft> = {};
      for (const name of names) {
        const row = rows.find((item) => item.name === name);
        if (row?.id) ids.current[name] = row.id;
        const savedPrice = row?.price ? String(Math.round(row.price)) : "";
        const typed = prices.current[name];
        const local = current[name];
        const offered = Boolean(row) && row?.enabled !== false;
        const keepPrice = hydrated.current && Boolean(local?.on) && typed !== undefined && typed !== savedPrice;
        const keepOn = hydrated.current && local !== undefined && local.on !== offered && saving;
        next[name] = {
          on: keepOn ? local.on : offered,
          price: keepPrice ? typed : savedPrice,
          id: row?.id ?? local?.id ?? ids.current[name],
        };
      }
      return next;
    });
    hydrated.current = true;
  }, [names, rows, persist.isPending]);
  return (
    <article className="card-soft overflow-hidden">
      <button
        type="button"
        className="block w-full text-left"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <div className="relative h-44 bg-secondary">
          {image.trim() ? (
            <img
              src={resolveMediaUrl(image.trim())}
              alt=""
              width={640}
              height={176}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="grid h-full place-items-center text-sm text-muted-foreground">Sin imagen</div>
          )}
        </div>
        <div className="flex items-center justify-between px-5 py-4">
          <h2 className="font-display text-2xl font-bold text-primary">{title}</h2>
          <span className="text-sm text-muted-foreground">{open ? "Cerrar" : "Abrir"}</span>
        </div>
      </button>
      <div className="space-y-4 px-5 pb-5">
        <div>
          <Label htmlFor={`image-${title}`}>Imagen</Label>
          <Input
            id={`image-${title}`}
            className="mt-1.5 h-11 rounded-xl"
            value={image}
            placeholder="URL de la imagen"
            onChange={(event) => setImage(event.target.value)}
            onBlur={() => {
              if (!image.trim() && !service?.id) return;
              onSaveImage(image.trim());
            }}
          />
        </div>
        {open ? (
          <ul className="grid gap-3">
            {names.map((name) => {
              const draft = drafts[name] ?? { on: false, price: "" };
              return (
                <li key={name} className="rounded-2xl bg-secondary/50 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-medium text-foreground">{name}</p>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground">{draft.on ? "Activo" : "Apagado"}</span>
                      <Switch
                        checked={draft.on}
                        aria-label={`Activar ${name}`}
                        className="h-6 w-11"
                        onCheckedChange={(checked) => {
                          const on = checked === true;
                          setDrafts((current) => ({
                            ...current,
                            [name]: { ...draft, on },
                          }));
                          persist.mutate(
                            {
                              name,
                              price: prices.current[name] ?? draft.price,
                              id: ids.current[name] ?? draft.id,
                              enabled: on,
                            },
                            {
                              onError: () =>
                                setDrafts((current) => ({
                                  ...current,
                                  [name]: { ...draft, on: !on },
                                })),
                            },
                          );
                        }}
                      />
                    </div>
                  </div>
                  {draft.on ? (
                    <label className="mt-3 block text-xs text-muted-foreground">
                      Precio
                      <Input
                        className="mt-1.5 h-11 rounded-xl"
                        inputMode="numeric"
                        value={draft.price}
                        placeholder="Sin precio"
                        onChange={(event) => {
                          prices.current[name] = event.target.value;
                          setDrafts((current) => ({
                            ...current,
                            [name]: { ...draft, price: event.target.value },
                          }));
                        }}
                        onBlur={(event) => {
                          if (!draft.on) return;
                          const id = ids.current[name] ?? draft.id;
                          if (!id) return;
                          persist.mutate({ name, price: event.target.value, id, enabled: true });
                        }}
                      />
                    </label>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>
    </article>
  );
}

export function VeterinaryServicesDraft({
  embedded = false,
  section,
}: {
  embedded?: boolean;
  section?: VetDraftSection;
}) {
  const qc = useQueryClient();
  const services = useQuery({
    queryKey: ["services", "veterinary-groups"],
    queryFn: () => api<ServiceRow[]>("/services?category=veterinary"),
  });
  const save = useMutation({
    mutationFn: ({ title, imageUrl, id }: { title: string; imageUrl: string; id?: string | undefined }) => {
      const row = (services.data ?? []).find((item) => item.id === id || item.name === title);
      return api("/services", {
        method: "PUT",
        body: serviceBody(row, {
          id: id ?? row?.id,
          name: title,
          image_url: imageUrl || null,
          is_public: row?.is_public ?? false,
          enabled: row?.enabled ?? true,
          price: row?.price ?? 0,
        }),
      });
    },
    onSuccess: async () => {
      toast.success("Imagen guardada");
      await qc.invalidateQueries({ queryKey: ["services", "veterinary-groups"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const rows = services.data ?? [];
  const showGroups = !section || section === "cirugias";
  const showExams = !section || section === "examenes";
  const showVaccines = !section || section === "vacunas";
  const body = (
    <>
      {showGroups ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <GroupWindow
            title="Cirugías"
            names={SURGERIES}
            service={rows.find((row) => row.name === "Cirugías")}
            rows={services.data}
            onSaveImage={(imageUrl) =>
              save.mutate({
                title: "Cirugías",
                imageUrl,
                id: rows.find((row) => row.name === "Cirugías")?.id,
              })
            }
          />
          <GroupWindow
            title="Laboratorio e imágenes"
            names={IMAGING}
            service={rows.find((row) => row.name === "Laboratorio e imágenes")}
            rows={services.data}
            onSaveImage={(imageUrl) =>
              save.mutate({
                title: "Laboratorio e imágenes",
                imageUrl,
                id: rows.find((row) => row.name === "Laboratorio e imágenes")?.id,
              })
            }
          />
        </div>
      ) : null}
      {showExams || showVaccines ? (
        <div className={showGroups ? "mt-8 grid gap-6 lg:grid-cols-2" : "grid gap-6"}>
          {showExams ? <CatalogEditor kind="exam" title="Exámenes de la clínica" /> : null}
          {showVaccines ? <CatalogEditor kind="vaccine" title="Vacunas de la clínica" /> : null}
        </div>
      ) : null}
    </>
  );
  if (embedded) return body;
  return (
    <AppShell title="Servicios" subtitle="Fichas de servicio (imagen del home)">
      {body}
    </AppShell>
  );
}

type CatalogItem = {
  id: string;
  kind: string;
  name: string;
  enabled?: boolean;
  price?: number | null;
  image_url?: string | null;
};

function CatalogPhotoField({
  item,
  onSave,
}: {
  item: CatalogItem;
  onSave: (imageUrl: string) => void;
}) {
  const [image, setImage] = useState(item.image_url ?? "");
  useEffect(() => {
    setImage(item.image_url ?? "");
  }, [item.image_url]);
  const preview = image.trim();
  return (
    <div className="grid gap-2 sm:grid-cols-[4rem_1fr] sm:items-end">
      <div className="h-16 w-16 overflow-hidden rounded-xl bg-secondary">
        {preview ? (
          <img
            src={resolveMediaUrl(preview)}
            alt=""
            width={64}
            height={64}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="grid h-full place-items-center px-1 text-center text-[11px] text-muted-foreground">
            Sin imagen
          </div>
        )}
      </div>
      <div>
        <Label htmlFor={`catalog-image-${item.id}`}>Imagen</Label>
        <Input
          id={`catalog-image-${item.id}`}
          className="mt-1.5 h-11 rounded-xl"
          value={image}
          placeholder="URL de la imagen"
          onChange={(event) => setImage(event.target.value)}
          onBlur={(event) => {
            const next = event.currentTarget.value.trim();
            if (next === (item.image_url ?? "").trim()) return;
            onSave(next);
          }}
        />
      </div>
    </div>
  );
}

function CatalogEditor({ kind, title }: { kind: "exam" | "vaccine"; title: string }) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const catalog = useQuery({
    queryKey: ["veterinary", "catalog", kind],
    queryFn: () => api<{ items: CatalogItem[] }>(`/veterinary/catalog?kind=${kind}`),
  });
  const add = useMutation({
    mutationFn: () =>
      api("/veterinary/catalog", {
        method: "POST",
        body: { kind, name, enabled: kind === "exam" },
      }),
    onSuccess: async () => {
      setName("");
      await qc.invalidateQueries({ queryKey: ["veterinary", "catalog", kind] });
      await qc.invalidateQueries({ queryKey: ["servicios-catalogo"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const patch = useMutation({
    mutationFn: (body: {
      id: string;
      enabled?: boolean | undefined;
      price?: number | null | undefined;
      image_url?: string | null | undefined;
    }) =>
      api(`/veterinary/catalog/${body.id}`, {
        method: "PATCH",
        body:
          body.image_url !== undefined
            ? { image_url: body.image_url }
            : { enabled: body.enabled, price: body.price },
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["veterinary", "catalog", kind] });
      await qc.invalidateQueries({ queryKey: ["servicios-catalogo"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/veterinary/catalog/${id}`, { method: "DELETE" }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["veterinary", "catalog", kind] });
      await qc.invalidateQueries({ queryKey: ["servicios-catalogo"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const items = catalog.data?.items ?? [];
  return (
    <section className="card-soft p-5">
      <h2 className="font-display text-xl font-bold text-primary">{title}</h2>
      {kind === "vaccine" ? (
        <p className="mt-1 text-sm text-muted-foreground">
          Activá las vacunas que ofrece la clínica. El precio se toma del inventario y no incluye la consulta.
        </p>
      ) : (
        <p className="mt-1 text-sm text-muted-foreground">
          Activá los exámenes que realiza la clínica. Para solicitarlos deben tener precio.
        </p>
      )}
      <form
        className="mt-4 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim()) add.mutate();
        }}
      >
        <div className="min-w-0 flex-1">
          <Label htmlFor={`catalog-name-${kind}`}>Nombre</Label>
          <Input
            id={`catalog-name-${kind}`}
            className="mt-1.5 h-11 rounded-xl"
            value={name}
            placeholder="Nombre"
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <Button type="submit" className="mt-6 rounded-xl" disabled={add.isPending || !name.trim()}>
          Agregar
        </Button>
      </form>
      <ul className="mt-4 grid gap-2">
        {items.map((item) => (
          <li key={item.id} className="grid gap-2 rounded-2xl bg-secondary/60 px-4 py-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium">{item.name}</span>
              <button type="button" className="text-muted-foreground" onClick={() => remove.mutate(item.id)}>
                Quitar
              </button>
            </div>
            <CatalogPhotoField
              item={item}
              onSave={(imageUrl) => patch.mutate({ id: item.id, image_url: imageUrl || null })}
            />
            <div className="flex min-h-11 items-center justify-between gap-3">
              <span className="text-muted-foreground">{item.enabled ? "Activo" : "Apagado"}</span>
              <Switch
                checked={Boolean(item.enabled)}
                aria-label={`Activar ${item.name}`}
                className="h-6 w-11"
                onCheckedChange={(checked) =>
                  patch.mutate({ id: item.id, enabled: checked === true, price: item.price })
                }
              />
            </div>
            {kind === "exam" ? (
              <div>
                <Label htmlFor={`exam-price-${item.id}`}>Precio (COP)</Label>
                <Input
                  id={`exam-price-${item.id}`}
                  className="mt-1 h-11 rounded-xl"
                  defaultValue={item.price ?? ""}
                  onBlur={(event) => {
                    const raw = event.target.value.trim();
                    const next = raw === "" ? null : Number(raw);
                    if (next != null && (!Number.isFinite(next) || next < 0)) {
                      toast.error("El precio no puede ser menor que cero.");
                      return;
                    }
                    if (next === (item.price ?? null)) return;
                    patch.mutate({ id: item.id, enabled: item.enabled, price: next });
                  }}
                />
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
