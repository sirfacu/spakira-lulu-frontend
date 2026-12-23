import { pageTitle } from "@/lib/page-title";
import { useEffect, useMemo, useState } from "react";
import { createFileRoute, useNavigate, useRouteContext } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  Clock,
  Pencil,
  Plus,
  Trash2,
  CalendarClock,
  CalendarPlus,
  GripVertical,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Empty } from "@/components/ui-kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ReorderList } from "@/components/reorder-list";
import { ServiceDetailDialog } from "@/components/service-detail-dialog";
import { ServiceActivityAdmin } from "@/components/service-activity-admin";
import {
  ServiceMaterialsEditor,
  draftsToApiPayload,
  type ServiceMaterialDraft,
} from "@/components/service-materials-editor";
import { BreedChargeQuote } from "@/components/breed-charge-quote";
import { ServiceCostByBreedPanel } from "@/components/service-cost-by-breed-panel";
import { AntipulgasSettings } from "@/components/antipulgas-settings";
import {
  breedPriceHintQuery,
  fetchAntipulgasConfig,
  inventoryQuery,
  panelServicesQuery,
  petsQuery,
  serviceActivityCatalogQuery,
  upsertService,
  deleteService,
  reorderServices,
  putServiceMaterials,
  type Service,
} from "@/lib/spa-queries";
import { copRange } from "@/lib/format";
import {
  DEFAULT_PRICE_NOTE,
  servicePriceHeadline,
  servicePriceHeadlineForClient,
  servicePriceModeFromService,
  servicePriceNote,
  servicePriceNoteForClient,
} from "@/lib/service-pricing";
import { requirePathAccess } from "@/lib/route-access";
import { permissionsFor } from "@/lib/roles";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/panel/precios")({
  beforeLoad: requirePathAccess("/panel/precios"),
  head: () => ({
    meta: [
      { title: pageTitle("Servicios") },
      {
        name: "description",
        content: "Catálogo de servicios de grooming publicables en Spa Kira.",
      },
      { property: "og:title", content: pageTitle("Servicios") },
    ],
  }),
  component: Servicios,
});

type ServiceForm = {
  name: string;
  description: string;
  price_mode: "fixed" | "variable";
  price: string;
  price_min: string;
  price_max: string;
  price_note: string;
  duration_min: string;
  image_url: string;
  is_public: boolean;
  publish_mode: "now" | "scheduled" | "draft";
  publish_at_local: string;
  activities: string[];
  uses_medicated: boolean;
  uses_colorimetry: boolean;
  category: "spa" | "veterinary";
};

const emptyForm = (): ServiceForm => ({
  name: "",
  description: "",
  price_mode: "fixed",
  price: "",
  price_min: "",
  price_max: "",
  price_note: DEFAULT_PRICE_NOTE,
  duration_min: "60",
  image_url: "",
  is_public: true,
  publish_mode: "now",
  publish_at_local: "",
  activities: [],
  uses_medicated: false,
  uses_colorimetry: false,
  category: "spa",
});

function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function serviceToForm(s: Service): ServiceForm {
  const pub = s.publish_at ? new Date(s.publish_at) : null;
  const scheduled = !!(pub && pub.getTime() > Date.now() && s.is_public);
  const mode = servicePriceModeFromService(s);
  const min = s.price_min ?? s.price;
  return {
    name: s.name ?? "",
    description: s.description ?? "",
    price_mode: mode,
    price: s.price != null ? String(s.price) : min != null ? String(min) : "",
    price_min: min != null ? String(min) : "",
    price_max: s.price_max != null ? String(s.price_max) : "",
    price_note: s.price_note?.trim() || DEFAULT_PRICE_NOTE,
    duration_min: String(s.duration_min ?? 60),
    image_url: s.image_url ?? "",
    is_public: s.is_public,
    publish_mode: !s.is_public ? "draft" : scheduled ? "scheduled" : "now",
    publish_at_local: toLocalInput(s.publish_at),
    activities: [...(s.activities ?? [])].filter((a) => a !== "accesorios"),
    uses_medicated: Boolean(s.uses_medicated),
    uses_colorimetry: Boolean(s.uses_colorimetry),
    category: s.category === "veterinary" ? "veterinary" : "spa",
  };
}

function publishBadge(s: Service): { label: string; className: string } {
  if (!s.is_public) {
    return { label: "Borrador", className: "bg-muted text-muted-foreground" };
  }
  if (s.publish_at && new Date(s.publish_at).getTime() > Date.now()) {
    return { label: "Programado", className: "bg-gold/25 text-gold-foreground" };
  }
  return { label: "En página", className: "bg-mint/25 text-mint-foreground" };
}

function Servicios() {
  const navigate = useNavigate();
  const { user } = useRouteContext({ from: "/_authenticated" });
  const veterinaryOn = Boolean(
    (user as { veterinary_enabled?: boolean } | undefined)?.veterinary_enabled,
  );
  const services = useQuery({
    ...panelServicesQuery,
    queryKey: ["services", veterinaryOn ? "with-veterinary" : "spa"],
    queryFn: () =>
      api<Service[]>(veterinaryOn ? "/services?category=all" : "/services"),
  });
  const activityCatalog = useQuery(serviceActivityCatalogQuery);
  const pets = useQuery(petsQuery);
  const serverList = useMemo(
    () =>
      [...(services.data ?? [])].sort(
        (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.name.localeCompare(b.name),
      ),
    [services.data],
  );
  const [list, setList] = useState<Service[]>([]);
  useEffect(() => {
    setList(serverList);
  }, [serverList]);

  const perms = permissionsFor(user?.role);
  const canManage = perms.canManagePrices;
  const inventoryForRule = useQuery({ ...inventoryQuery, enabled: canManage });
  const qc = useQueryClient();
  const [editing, setEditing] = useState<Service | null | "new">(null);
  const [form, setForm] = useState<ServiceForm>(emptyForm());
  const [detailService, setDetailService] = useState<Service | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ name: string; id: string } | null>(null);
  const [materialDrafts, setMaterialDrafts] = useState<ServiceMaterialDraft[]>([]);
  const [clientPetId, setClientPetId] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"todos" | "spa" | "veterinary">("todos");
  const includeAntipulgas = form.activities.includes("pulgas");
  const antipulgasRule = useQuery({
    queryKey: ["antipulgas-config"],
    queryFn: fetchAntipulgasConfig,
    enabled: canManage && includeAntipulgas,
  });

  const clientPets = pets.data ?? [];
  useEffect(() => {
    if (!perms.isCliente) return;
    if (!clientPetId && clientPets[0]?.id) setClientPetId(clientPets[0].id);
  }, [clientPets, clientPetId, perms.isCliente]);

  const selectedClientPet = clientPets.find((p) => p.id === clientPetId) ?? clientPets[0] ?? null;
  const breedHint = useQuery(breedPriceHintQuery(perms.isCliente ? selectedClientPet?.id : null));

  const closeEditor = () => {
    setEditing(null);
    setMaterialDrafts([]);
  };

  const openNew = () => {
    setForm(emptyForm());
    setMaterialDrafts([]);
    setEditing("new");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openEdit = (s: Service) => {
    setForm(serviceToForm(s));
    setMaterialDrafts([]);
    setEditing(s);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const reorderMut = useMutation({
    mutationFn: (ids: string[]) => reorderServices(ids),
    onError: (err: Error) => {
      toast.error(err.message);
      setList(serverList);
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["services"] });
    },
  });

  const saveMut = useMutation({
    mutationFn: async () => {
      if (!form.name.trim()) throw new Error("Nombre requerido");
      const is_public = form.publish_mode !== "draft";
      let publish_at: string | null = null;
      if (form.publish_mode === "now") {
        publish_at = new Date().toISOString();
      } else       if (form.publish_mode === "scheduled") {
        if (!form.publish_at_local) throw new Error("Indicá la fecha de publicación");
        publish_at = new Date(form.publish_at_local).toISOString();
        if (Number.isNaN(Date.parse(publish_at))) throw new Error("Fecha inválida");
      }

      const variable = form.price_mode === "variable";
      const priceMin = variable ? Number(form.price_min || 0) : Number(form.price || 0);
      const maxRaw = form.price_max.trim();
      const priceMax = variable ? (maxRaw === "" ? null : Number(maxRaw)) : priceMin;
      if (variable && priceMax != null && priceMax < priceMin) {
        throw new Error("El precio máximo no puede ser menor al mínimo");
      }
      const priceNote = variable
        ? form.price_note.trim() || DEFAULT_PRICE_NOTE
        : null;

      return upsertService({
        id: editing && typeof editing === "object" ? editing.id : undefined,
        name: form.name.trim(),
        description: form.description.trim() || null,
        price: priceMin,
        price_min: priceMin,
        price_max: priceMax,
        price_note: priceNote,
        duration_min: Number(form.duration_min || 60),
        image_url: form.image_url.trim() || null,
        sort_order:
          editing && typeof editing === "object"
            ? editing.sort_order ?? list.length
            : list.length,
        publish_at,
        activities:
          veterinaryOn && form.category === "veterinary"
            ? []
            : form.activities.filter((a) => a !== "accesorios"),
        uses_medicated: veterinaryOn && form.category === "veterinary" ? false : form.uses_medicated,
        uses_colorimetry: veterinaryOn && form.category === "veterinary" ? false : form.uses_colorimetry,
        category: veterinaryOn ? form.category : "spa",
        is_public: veterinaryOn && form.category === "veterinary" ? false : is_public,
      }).then(async (saved) => {
        if (veterinaryOn && form.category === "veterinary") {
          await putServiceMaterials(saved.id, []);
        } else if (materialDrafts.length) {
          await putServiceMaterials(saved.id, draftsToApiPayload(materialDrafts));
        } else if (saved.id) {
          await putServiceMaterials(saved.id, []);
        }
        return saved;
      });
    },
    onSuccess: async () => {
      toast.success(editing === "new" ? "Servicio creado" : "Servicio actualizado");
      closeEditor();
      await qc.invalidateQueries({ queryKey: ["services"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteService(id),
    onSuccess: async () => {
      toast.success("Servicio eliminado");
      closeEditor();
      await qc.invalidateQueries({ queryKey: ["services"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <AppShell
      title="Servicios"
      subtitle={
        canManage
          ? "Arrastrá las fichas para ordenar · programá la publicación en la página"
          : "Listado oficial (solo lectura)"
      }
      actions={
        canManage && !editing ? (
          <Button className="rounded-xl" onClick={openNew}>
            <Plus className="mr-2 h-4 w-4" /> Nuevo servicio
          </Button>
        ) : null
      }
    >
      {editing && canManage ? (
        <div className="mt-2">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <Button variant="outline" className="rounded-xl" onClick={closeEditor}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Volver al listado
            </Button>
            <div className="flex flex-wrap gap-2">
              {editing !== "new" ? (
                <Button
                  variant="destructive"
                  className="rounded-xl"
                  onClick={() => {
                    if (typeof editing === "object") {
                      setPendingDelete({ name: editing.name, id: editing.id });
                    }
                  }}
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Eliminar
                </Button>
              ) : null}
              <Button variant="outline" className="rounded-xl" onClick={closeEditor}>
                Cancelar
              </Button>
              <Button
                className="rounded-xl"
                disabled={saveMut.isPending}
                onClick={() => saveMut.mutate()}
              >
                Guardar
              </Button>
            </div>
          </div>

          <div className="card-soft p-6 lg:p-8">
            <h2 className="font-display text-2xl font-bold text-primary">
              {editing === "new" ? "Nuevo servicio" : `Editar: ${editing.name}`}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {form.category === "veterinary"
                ? "Nombre, precio y duración. El servicio clínico no se publica en la página."
                : "Datos, precio, publicación, actividades e insumos en la misma pantalla."}
            </p>

            <div className="mt-8 grid gap-8 xl:grid-cols-2">
              <div className="space-y-8">
                <section className="space-y-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Datos del servicio
                  </h3>
                  <div className="space-y-2">
                    <Label>Nombre *</Label>
                    <Input
                      value={form.name}
                      onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                      className="h-11 rounded-xl"
                    />
                  </div>
                  {veterinaryOn ? (
                    <div className="space-y-2">
                      <Label>Categoría</Label>
                      <Select
                        value={form.category}
                        onValueChange={(value) =>
                          setForm((current) => ({
                            ...current,
                            category: value === "veterinary" ? "veterinary" : "spa",
                            activities: value === "veterinary" ? [] : current.activities,
                            uses_medicated: value === "veterinary" ? false : current.uses_medicated,
                            uses_colorimetry: value === "veterinary" ? false : current.uses_colorimetry,
                          }))
                        }
                      >
                        <SelectTrigger className="h-11 rounded-xl">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="spa">Spa</SelectItem>
                          <SelectItem value="veterinary">Veterinaria</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  ) : null}
                  <div className="space-y-2">
                    <Label>Descripción</Label>
                    <Textarea
                      value={form.description}
                      onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                      className="min-h-[180px] rounded-xl text-sm leading-relaxed"
                      rows={8}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>URL imagen</Label>
                    <Textarea
                      value={form.image_url}
                      onChange={(e) => setForm((f) => ({ ...f, image_url: e.target.value }))}
                      className="min-h-[88px] rounded-xl font-mono text-xs leading-relaxed"
                      rows={4}
                      placeholder="https://…"
                    />
                  </div>
                </section>

                <section className="space-y-4 border-t border-border/70 pt-8">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Precio y duración
                  </h3>
                  <div className="space-y-2">
                    <Label>Tipo de precio</Label>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {(
                        [
                          ["fixed", "Precio fijo"],
                          ["variable", "Precio variable (rango)"],
                        ] as const
                      ).map(([value, label]) => (
                        <label
                          key={value}
                          className="flex cursor-pointer items-center gap-3 rounded-xl border border-border px-4 py-3 text-sm"
                        >
                          <input
                            type="radio"
                            name="price_mode"
                            checked={form.price_mode === value}
                            onChange={() => setForm((f) => ({ ...f, price_mode: value }))}
                          />
                          {label}
                        </label>
                      ))}
                    </div>
                  </div>
                  {form.price_mode === "fixed" ? (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label>Precio (COP)</Label>
                        <Input
                          type="number"
                          value={form.price}
                          onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                          className="h-11 rounded-xl"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Duración (min)</Label>
                        <Input
                          type="number"
                          value={form.duration_min}
                          onChange={(e) => setForm((f) => ({ ...f, duration_min: e.target.value }))}
                          className="h-11 rounded-xl"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label>Precio mínimo (COP)</Label>
                          <Input
                            type="number"
                            value={form.price_min}
                            onChange={(e) => setForm((f) => ({ ...f, price_min: e.target.value }))}
                            className="h-11 rounded-xl"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Precio máximo (COP)</Label>
                          <Input
                            type="number"
                            value={form.price_max}
                            onChange={(e) => setForm((f) => ({ ...f, price_max: e.target.value }))}
                            className="h-11 rounded-xl"
                            placeholder="Vacío = desde el mínimo"
                          />
                          <p className="text-xs text-muted-foreground">
                            Si lo dejás vacío, el catálogo muestra “Desde $mínimo”.
                          </p>
                        </div>
                      </div>
                      <div className="space-y-2 sm:max-w-xs">
                        <Label>Duración (min)</Label>
                        <Input
                          type="number"
                          value={form.duration_min}
                          onChange={(e) => setForm((f) => ({ ...f, duration_min: e.target.value }))}
                          className="h-11 rounded-xl"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Nota para el cliente</Label>
                        <Textarea
                          value={form.price_note}
                          onChange={(e) => setForm((f) => ({ ...f, price_note: e.target.value }))}
                          className="min-h-[88px] rounded-xl text-sm leading-relaxed"
                          rows={4}
                        />
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          {form.category === "veterinary"
                            ? "Aparece en la ficha del servicio y en los correos de la cita."
                            : "Aparece en la ficha del servicio y en los correos de cita. El valor final se confirma en recepción. Puede variar por medicado, tinte u otros adicionales."}
                        </p>
                      </div>
                    </div>
                  )}
                </section>

                {form.category === "veterinary" ? null : (
                <section className="space-y-4 border-t border-border/70 pt-8">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Publicación
                  </h3>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {(
                      [
                        ["now", "Publicar ahora"],
                        ["scheduled", "Programar fecha"],
                        ["draft", "Borrador (no visible)"],
                      ] as const
                    ).map(([value, label]) => (
                      <label
                        key={value}
                        className="flex cursor-pointer items-center gap-3 rounded-xl border border-border px-4 py-3 text-sm"
                      >
                        <input
                          type="radio"
                          name="publish_mode"
                          checked={form.publish_mode === value}
                          onChange={() => setForm((f) => ({ ...f, publish_mode: value }))}
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                  {form.publish_mode === "scheduled" ? (
                    <div className="space-y-2 sm:max-w-sm">
                      <Label>Fecha y hora de aparición</Label>
                      <Input
                        type="datetime-local"
                        value={form.publish_at_local}
                        onChange={(e) => setForm((f) => ({ ...f, publish_at_local: e.target.value }))}
                        className="h-11 rounded-xl"
                      />
                    </div>
                  ) : null}
                </section>
                )}
              </div>

              {form.category === "veterinary" ? null : (
              <div className="space-y-8">
                <section className="space-y-3">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Actividades incluidas
                    </h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Matching de personal · visible en “Leer más”
                    </p>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {(activityCatalog.data ?? [])
                      .filter((item) => item.id !== "accesorios")
                      .map((item) => {
                      const on = form.activities.includes(item.id);
                      return (
                        <label
                          key={item.id}
                          className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm ${
                            on
                              ? "border-accent bg-accent/10 text-accent"
                              : "border-border text-muted-foreground"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={on}
                            onChange={() =>
                              setForm((f) => ({
                                ...f,
                                activities: on
                                  ? f.activities.filter((a) => a !== item.id)
                                  : [...f.activities, item.id],
                              }))
                            }
                          />
                          {item.label}
                        </label>
                      );
                    })}
                  </div>
                </section>

                <section className="space-y-3">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Alistamiento en recepción
                    </h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      No pongas ml acá. En la cita se elige el producto y se cobra a precio de
                      venta.
                    </p>
                  </div>
                  <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-border px-4 py-3 text-sm">
                    <input
                      type="checkbox"
                      checked={form.uses_medicated}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, uses_medicated: e.target.checked }))
                      }
                    />
                    Usa medicado
                  </label>
                  <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-border px-4 py-3 text-sm">
                    <input
                      type="checkbox"
                      checked={form.uses_colorimetry}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, uses_colorimetry: e.target.checked }))
                      }
                    />
                    Usa colorimetría
                  </label>
                </section>

                <ServiceMaterialsEditor
                  serviceId={editing && typeof editing === "object" ? editing.id : null}
                  onChange={setMaterialDrafts}
                  includedAntipulgasName={
                    includeAntipulgas
                      ? antipulgasRule.data?.inventory_item_name || "Antipulgas"
                      : null
                  }
                />

                <ServiceCostByBreedPanel
                  serviceId={editing && typeof editing === "object" ? editing.id : null}
                  materialDrafts={materialDrafts}
                  includeAntipulgas={includeAntipulgas}
                />

                <BreedChargeQuote />
              </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="text-center">
            <span className="font-script text-3xl text-accent">Nuestros</span>
            <h2 className="font-display text-3xl font-bold text-primary">Servicios</h2>
            <div className="gold-rule mx-auto mt-4 max-w-xs" />
            {!canManage ? (
              <p className="mt-3 text-sm text-muted-foreground">
                {perms.isCliente
                  ? breedHint.data?.price_min != null
                    ? `Referencia según la raza de ${selectedClientPet?.name ?? "tu mascota"}. El valor final se confirma al llegar.`
                    : selectedClientPet
                      ? "Elegí un servicio y agendá. Si tenemos rango para su raza, lo verás abajo."
                      : "Elegí un servicio y agendá. El valor se confirma al llegar."
                  : "Como Staff solo podés consultar. Crear, editar o programar es solo admin."}
              </p>
            ) : null}
          </div>

          {perms.isCliente && clientPets.length ? (
            <div className="mx-auto mt-5 max-w-md text-left">
              <Label className="text-xs text-muted-foreground">
                {clientPets.length > 1 ? "Precios para" : "Precios según"}
              </Label>
              {clientPets.length > 1 ? (
                <Select value={clientPetId} onValueChange={setClientPetId}>
                  <SelectTrigger className="mt-1.5 h-11 rounded-xl">
                    <SelectValue placeholder="Elegí tu peludito" />
                  </SelectTrigger>
                  <SelectContent>
                    {clientPets.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                        {(p.breed_name || p.breed) ? ` · ${p.breed_name || p.breed}` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <p className="mt-1 text-sm font-medium text-foreground">
                  {selectedClientPet?.name}
                  {(selectedClientPet?.breed_name || selectedClientPet?.breed)
                    ? ` · ${selectedClientPet?.breed_name || selectedClientPet?.breed}`
                    : ""}
                </p>
              )}
            </div>
          ) : null}

          {canManage ? <AntipulgasSettings items={inventoryForRule.data ?? []} /> : null}

          {veterinaryOn ? (
            <div className="mt-6 flex flex-wrap gap-2">
              {(
                [
                  ["todos", "Todos"],
                  ["spa", "Spa"],
                  ["veterinary", "Veterinaria"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`rounded-full border px-3 py-1 text-xs ${
                    categoryFilter === id
                      ? "border-accent bg-accent/15"
                      : "border-border text-muted-foreground"
                  }`}
                  onClick={() => setCategoryFilter(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : null}

          <ReorderList
        items={
          veterinaryOn && categoryFilter !== "todos"
            ? list.filter((item) => (item.category || "spa") === categoryFilter)
            : list
        }
        disabled={!canManage || (veterinaryOn && categoryFilter !== "todos")}
        className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4"
        onReorder={(next) => {
          if (veterinaryOn && categoryFilter !== "todos") return;
          setList(next);
          reorderMut.mutate(next.map((s) => s.id));
        }}
        renderItem={(s, { isDragging, dragHandleProps }) => {
          const badge = publishBadge(s);
          return (
            <article
              className={cn(
                "card-soft group flex h-full flex-col overflow-hidden transition-all duration-300 hover:-translate-y-1.5 hover:shadow-lift",
                isDragging && "opacity-60",
              )}
            >
              <div className="relative h-44 overflow-hidden bg-secondary">
                {s.image_url ? (
                  <img
                    src={s.image_url}
                    alt={`Servicio ${s.name}`}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                ) : (
                  <div className="grid h-full place-items-center text-sm text-muted-foreground">
                    Sin imagen
                  </div>
                )}
                {canManage ? (
                  <div
                    className="absolute left-3 top-3 grid h-9 w-9 cursor-grab place-items-center rounded-xl bg-card/95 text-primary shadow-sm active:cursor-grabbing"
                    aria-label="Arrastrar para reordenar"
                    {...dragHandleProps}
                  >
                    <GripVertical className="h-4 w-4" />
                  </div>
                ) : null}
                <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-card/90 px-2.5 py-1 text-[11px] font-medium text-primary backdrop-blur">
                  <Clock className="h-3 w-3" /> {s.duration_min} min
                </span>
                {perms.isCliente ? null : (
                <span
                  className={`absolute ${canManage ? "left-14" : "left-3"} top-3 rounded-full px-2.5 py-1 text-[11px] font-medium backdrop-blur ${badge.className}`}
                >
                  {badge.label}
                </span>
                )}
              </div>
              <div className="flex flex-1 flex-col p-5">
                <h3 className="font-display text-lg font-bold text-primary">
                  {s.name}
                  {veterinaryOn ? (
                    <span className="ml-2 align-middle text-xs font-medium text-muted-foreground">
                      {s.category === "veterinary" ? "Veterinaria" : "Spa"}
                    </span>
                  ) : null}
                </h3>
                <p className="mt-2 line-clamp-2 flex-1 text-sm leading-relaxed text-muted-foreground">
                  {s.description || "Sin descripción"}
                </p>
                {s.publish_at && s.is_public && new Date(s.publish_at).getTime() > Date.now() ? (
                  <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <CalendarClock className="h-3.5 w-3.5" />
                    Visible desde{" "}
                    {new Date(s.publish_at).toLocaleString("es-CO", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                ) : null}
                <div className="mt-4">
                  <p className="font-display text-xl font-bold text-accent">
                    {perms.isCliente
                      ? servicePriceHeadlineForClient(s, breedHint.data, !!selectedClientPet)
                      : servicePriceHeadline(s)}
                  </p>
                  {(perms.isCliente
                    ? servicePriceNoteForClient(s, breedHint.data, !!selectedClientPet)
                    : servicePriceNote(s)) ? (
                    <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                      {perms.isCliente
                        ? servicePriceNoteForClient(s, breedHint.data, !!selectedClientPet)
                        : servicePriceNote(s)}
                    </p>
                  ) : null}
                </div>
                {perms.isCliente ? (
                  <div className="mt-4 grid gap-2">
                    <Button
                      variant="outline"
                      className="h-11 w-full rounded-xl"
                      onClick={() => setDetailService(s)}
                    >
                      Leer más
                    </Button>
                    <Button
                      className="h-11 w-full rounded-xl"
                      onClick={() =>
                        void navigate({
                          to: "/panel/agenda",
                          search: { service: s.id, google: undefined },
                        })
                      }
                    >
                      <CalendarPlus className="mr-2 h-4 w-4" /> Agendar
                    </Button>
                  </div>
                ) : null}
                {!perms.isCliente && !canManage ? (
                  <Button
                    variant="outline"
                    className="mt-4 h-11 w-full rounded-xl"
                    onClick={() => setDetailService(s)}
                  >
                    Leer más
                  </Button>
                ) : null}
                {canManage ? (
                  <div className="mt-4 flex gap-2">
                    <Button
                      variant="outline"
                      className="h-11 flex-1 rounded-xl"
                      onClick={() => openEdit(s)}
                    >
                      <Pencil className="mr-2 h-4 w-4" /> Editar
                    </Button>
                    <Button
                      variant="destructive"
                      size="icon"
                      className="h-11 w-11 rounded-xl"
                      aria-label={`Eliminar ${s.name}`}
                      onClick={() => {
                        setPendingDelete({ name: s.name, id: s.id });
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ) : null}
              </div>
            </article>
          );
        }}
      />

      {canManage ? (
        <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          <button
            type="button"
            onClick={openNew}
            className="card-soft group flex min-h-[22rem] flex-col items-center justify-center gap-3 border-dashed border-primary/25 bg-primary/[0.03] text-primary transition-all duration-300 hover:-translate-y-1.5 hover:border-primary/45 hover:bg-primary/[0.06] hover:shadow-lift"
            aria-label="Agregar servicio"
          >
            <span className="grid h-16 w-16 place-items-center rounded-full bg-primary/10 transition-transform duration-300 group-hover:scale-105">
              <Plus className="h-8 w-8" strokeWidth={2.25} />
            </span>
            <span className="font-display text-lg font-bold">Agregar servicio</span>
          </button>
        </div>
      ) : null}

      {!list.length && !canManage ? <Empty message="Sin servicios." /> : null}
        </>
      )}

      {canManage && !editing ? <ServiceActivityAdmin /> : null}

      <ServiceDetailDialog
        service={detailService}
        open={!!detailService}
        onOpenChange={(open) => {
          if (!open) setDetailService(null);
        }}
        showAgendar={!!detailService && (perms.isCliente || perms.isColaborador)}
        breedHint={perms.isCliente ? breedHint.data : null}
        petSelected={perms.isCliente && !!selectedClientPet}
        staffQuote={!perms.isCliente}
      />

      <ConfirmDialog
        open={!!pendingDelete}
        title={
          <>
            ¿Eliminar el servicio <span className="text-accent">{pendingDelete?.name}</span>?
          </>
        }
        description="Dejará de aparecer en el catálogo y en la agenda."
        onConfirm={() => {
          if (pendingDelete) deleteMut.mutate(pendingDelete.id);
        }}
        onOpenChange={(o) => {
          if (!o) setPendingDelete(null);
        }}
      />
    </AppShell>
  );
}
