import { useMemo, useState, type ComponentType, type ReactNode } from "react";
import { Link, useNavigate, useRouteContext, useSearch } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Bath,
  BedDouble,
  CalendarPlus,
  Camera,
  ChevronRight,
  FileText,
  Loader2,
  Pencil,
  Stethoscope,
  Syringe,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { KiraLoader } from "@/components/kira-loader";
import { PwaInstallCard } from "@/components/pwa-install-item";
import { Button } from "@/components/ui/button";
import { PhotoCropDialog } from "@/components/photo-crop-dialog";
import { resolveMediaUrl, uploadPhoto } from "@/lib/api";
import { ownerTabs, upcomingForPet } from "@/lib/owner-app";
import {
  MODULE_LABEL,
  formatAppointmentHour,
  hotelKindLabel,
  ownerTimelineModules,
  todayIso,
  type OwnerModule,
  type TimelineItem,
} from "@/lib/owner-timeline";
import { canAccessPath } from "@/lib/roles";
import { petsQuery, updatePet, type Pet } from "@/lib/spa-queries";
import { useOwnerTimelineItems } from "@/lib/use-owner-timeline";
import { cn } from "@/lib/utils";
import { canOpenCarnet } from "@/lib/vet-carnet";

const MODULE_ICON: Record<OwnerModule, ComponentType<{ className?: string }>> = {
  spa: Bath,
  hotel: BedDouble,
  vet: Stethoscope,
};
const MODULE_SEARCH = { spa: "spa", hotel: "hotel", vet: "veterinary" } as const;

const ROW =
  "flex min-h-[3.75rem] items-center gap-3.5 border-b border-border py-3 outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Foto de la mascota; sin foto o si no carga, su inicial. */
function PetImage({ pet, className }: { pet: Pet; className?: string }) {
  const src = resolveMediaUrl(pet.photo_url);
  const [failed, setFailed] = useState<string | null>(null);
  if (src && failed !== src) {
    return (
      <img
        src={src}
        alt=""
        onError={() => setFailed(src)}
        className={cn("h-full w-full object-cover", className)}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={cn(
        "grid h-full w-full place-items-center bg-blush font-display font-bold text-primary",
        className,
      )}
    >
      {pet.name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

/** Elegir la foto abre el recuadro; al aceptar se sube y se guarda en la ficha, sin pasar por la edición. */
function PetPhotoButton({ pet }: { pet: Pet }) {
  const qc = useQueryClient();
  const [picked, setPicked] = useState<File | null>(null);
  const save = useMutation({
    mutationFn: async (file: File) => {
      const { url } = await uploadPhoto(file);
      return updatePet(pet.id, { photo_url: url });
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["pets"] });
      toast.success(`La foto de ${pet.name} quedó guardada.`);
      setPicked(null);
    },
  });
  const hasPhoto = !!resolveMediaUrl(pet.photo_url);
  const label = save.isPending ? "Subiendo…" : hasPhoto ? "Cambiar foto" : "Agregar foto";
  return (
    <>
      <label
        className={cn(
          "absolute bottom-12 right-5 flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-card text-sm font-semibold text-primary focus-within:ring-2 focus-within:ring-ring lg:bottom-5",
          hasPhoto && !save.isPending ? "" : "px-4",
        )}
      >
        {save.isPending ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        ) : (
          <Camera className="h-4 w-4" aria-hidden />
        )}
        <span className={hasPhoto && !save.isPending ? "sr-only" : undefined}>{label}</span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="sr-only"
          disabled={save.isPending}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) setPicked(file);
          }}
        />
      </label>
      <PhotoCropDialog
        file={picked}
        onCancel={() => setPicked(null)}
        onConfirm={(file) => save.mutateAsync(file)}
      />
    </>
  );
}

function itemName(item: TimelineItem): string {
  if (item.reservation) return hotelKindLabel(item.reservation.service_kind);
  if (item.hospitalization) return "Internación";
  // El título es "Servicio · Mascota"; la mascota ya está a la vista.
  return item.title.replace(` · ${item.petName}`, "");
}

function longDay(day: string): string {
  return new Date(`${day}T12:00:00`).toLocaleDateString("es-CO", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

function itemWhen(item: TimelineItem): string {
  if (item.hospitalization) return `Desde el ${longDay(item.startsOn)}`;
  if (item.kind === "hotel-stay" && item.endsOn !== item.startsOn) {
    return `Del ${longDay(item.startsOn)} al ${longDay(item.endsOn)}`;
  }
  const hour = formatAppointmentHour(item.startsAt);
  const day = longDay(item.startsOn);
  return `${day.charAt(0).toUpperCase()}${day.slice(1)}${hour ? `, ${hour}` : ""}`;
}

function RowBody({
  icon: Icon,
  title,
  children,
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  children?: ReactNode;
}) {
  return (
    <>
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-blush text-primary">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold text-foreground">{title}</span>
        {children}
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
    </>
  );
}

function SectionTitle({ children }: { children: ReactNode }) {
  return <h3 className="mb-1 mt-7 text-base font-semibold text-foreground">{children}</h3>;
}

export function OwnerHome() {
  const { user } = useRouteContext({ from: "/_authenticated" });
  const search = useSearch({ from: "/_authenticated/panel/inicio" });
  const navigate = useNavigate();
  const pets = useQuery(petsQuery);
  const list = pets.data ?? [];
  const pet = list.find((p) => p.id === search.pet) ?? list[0] ?? null;
  const firstName = (user?.full_name ?? "").trim().split(/\s+/)[0];
  const title = firstName ? `Hola, ${firstName}` : "Inicio";

  return (
    <AppShell title={title} subtitle="Todo lo de tus mascotas" immersive={!!pet}>
      {pet ? (
        <PetHome
          key={pet.id}
          pet={pet}
          pets={list}
          onPick={(id) =>
            void navigate({ to: "/panel/inicio", search: { pet: id }, replace: true })
          }
        />
      ) : pets.isLoading ? (
        <KiraLoader variant="inline" className="mt-6" />
      ) : pets.isError ? (
        <div role="alert" className="card-soft p-5">
          <p className="text-sm">No pudimos cargar tus mascotas.</p>
          <Button className="mt-3 h-11 rounded-xl" onClick={() => void pets.refetch()}>
            Reintentar
          </Button>
        </div>
      ) : (
        <div className="card-soft p-5">
          <p className="text-sm">Registrá a tu mascota para empezar a agendar.</p>
          <Button asChild className="mt-3 h-11 rounded-xl">
            <Link to="/panel/mascotas" search={{ tab: "fichas", alta: undefined, from: undefined }}>
              Ir a Mascotas
            </Link>
          </Button>
        </div>
      )}
    </AppShell>
  );
}

function PetHome({ pet, pets, onPick }: { pet: Pet; pets: Pet[]; onPick: (id: string) => void }) {
  const { user } = useRouteContext({ from: "/_authenticated" });
  const modules = useMemo(() => ownerTimelineModules(user), [user]);
  const { items, hotel, appts, vetAppts, vetHosp } = useOwnerTimelineItems(modules);
  const sources = [hotel, appts, vetAppts, vetHosp];
  const loading = sources.some((q) => q.isLoading);
  const failed = sources.some((q) => q.isError);
  const next = upcomingForPet(items, pet.id, todayIso())[0];
  const servicesTab = ownerTabs(user).find((t) => t.id === "servicios");
  const canBook = canAccessPath(user?.role, "/panel/precios", user?.modules);
  const about = [pet.breed_name || pet.breed, pet.sex].filter(Boolean).join(", ");

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-10">
      <div className="relative -mx-4 h-[19.5rem] overflow-hidden bg-blush sm:-mx-6 sm:h-[24rem] lg:mx-0 lg:h-[30rem] lg:rounded-3xl">
        <PetImage pet={pet} className="text-[8rem]" />
        {pets.length > 1 ? (
          <div
            role="group"
            aria-label="Elegir mascota"
            className="absolute left-3 right-32 top-2 flex gap-2 overflow-x-auto p-1 lg:right-3"
          >
            {pets.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={p.id === pet.id}
                aria-label={p.name}
                onClick={() => onPick(p.id)}
                className={cn(
                  "h-12 w-12 shrink-0 overflow-hidden rounded-full border-[3px] text-lg outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  p.id === pet.id ? "border-primary" : "border-card",
                )}
              >
                <PetImage pet={p} />
              </button>
            ))}
          </div>
        ) : null}
        <PetPhotoButton pet={pet} />
      </div>

      <div className="relative -mx-4 -mt-8 min-w-0 rounded-t-[1.875rem] bg-background px-5 sm:-mx-6 sm:px-6 lg:mx-0 lg:mt-0 lg:bg-transparent lg:px-0">
        <h2 className="bone-tag -translate-y-1/2 lg:mt-7">
          <span className="block truncate">{pet.name}</span>
        </h2>
        {about ? <p className="-mt-2 text-sm text-muted-foreground">{about}</p> : null}

        <PwaInstallCard />

        <SectionTitle>Lo próximo</SectionTitle>
        {next ? (
          servicesTab ? (
            <Link to={servicesTab.to} className={ROW}>
              <RowBody icon={MODULE_ICON[next.module]} title={itemName(next)}>
                <span className="mt-0.5 block text-sm text-muted-foreground">{itemWhen(next)}</span>
                <span className="block text-sm font-medium text-primary">{next.statusLabel}</span>
              </RowBody>
            </Link>
          ) : null
        ) : (
          <p className="py-2 text-sm text-muted-foreground">
            {loading
              ? "Cargando…"
              : failed
                ? "No pudimos cargar lo próximo. Volvé a intentar en un momento."
                : `${pet.name} no tiene nada agendado.`}
          </p>
        )}
        {next && failed ? (
          <p className="py-2 text-sm text-muted-foreground">
            Una parte de tus servicios no cargó; puede faltar algo acá.
          </p>
        ) : null}

        {canBook ? (
          <>
            <SectionTitle>Agendar para {pet.name}</SectionTitle>
            {modules.length > 1 ? (
              <div className="mt-3 flex gap-2.5">
                {modules.map((m) => {
                  const Icon = MODULE_ICON[m];
                  return (
                    <Link
                      key={m}
                      to="/panel/precios"
                      search={{ modulo: MODULE_SEARCH[m], pet: pet.id }}
                      className="flex min-w-0 flex-1 flex-col items-center gap-2 rounded-2xl bg-blush px-1 py-4 text-sm font-medium text-foreground outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Icon className="h-7 w-7 text-primary" aria-hidden />
                      {MODULE_LABEL[m]}
                    </Link>
                  );
                })}
              </div>
            ) : (
              <Button asChild className="mt-3 h-12 w-full rounded-full sm:w-auto sm:px-8">
                <Link to="/panel/precios" search={{ pet: pet.id }}>
                  <CalendarPlus className="mr-2 h-4 w-4" aria-hidden /> Agendar
                </Link>
              </Button>
            )}
          </>
        ) : null}

        <SectionTitle>Todo sobre {pet.name}</SectionTitle>
        {canOpenCarnet(user) ? (
          <Link to="/panel/mascotas/carnet/$petId" params={{ petId: pet.id }} className={ROW}>
            <RowBody icon={Syringe} title="Carné de vacunas">
              <span className="block text-sm text-muted-foreground">Fechas y próximas dosis</span>
            </RowBody>
          </Link>
        ) : null}
        <Link
          to="/panel/mascotas"
          search={{ tab: "fichas", alta: undefined, from: undefined, ver: pet.id }}
          className={ROW}
        >
          <RowBody icon={FileText} title="Ficha e historial">
            <span className="block text-sm text-muted-foreground">
              Alergias, observaciones y servicios
            </span>
          </RowBody>
        </Link>
        <Link
          to="/panel/mascotas"
          search={{ tab: "fichas", alta: undefined, from: undefined, editar: pet.id }}
          className={ROW}
        >
          <RowBody icon={Pencil} title="Editar datos">
            <span className="block text-sm text-muted-foreground">Raza, peso, alergias y más</span>
          </RowBody>
        </Link>
      </div>
    </div>
  );
}
