import { useEffect, useRef, useState } from "react";
import { Link, useRouteContext } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, BadgeCheck, ImagePlus, Loader2, Plus, Printer, Trash2 } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Empty } from "@/components/ui-kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, resolveMediaUrl } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  EMPTY_DOSE_FORM,
  addCarnetDose,
  canConfirmDoses,
  canOpenCarnet,
  carnetAudience,
  carnetPrintQueryKey,
  carnetQueryKey,
  confirmCarnetDose,
  deleteCarnetDose,
  doseStatusMeta,
  fetchCarnet,
  fetchCarnetLabelBlob,
  formatCarnetDate,
  labelFileError,
  reminderText,
  todayBogotaIso,
  uploadCarnetLabel,
  validateDoseForm,
  validationLabel,
  type CarnetDose,
  type CarnetView,
  type DoseForm,
} from "@/lib/vet-carnet";

const PET_PLACEHOLDER = "/images/kira-face-grey.png";

type Tab = "dosis" | "etiquetas" | "avisos";

const TONE_CLASS: Record<"danger" | "warn" | "ok" | "muted", string> = {
  danger: "border-destructive/40 bg-destructive/10 text-destructive",
  warn: "border-amber-500/40 bg-amber-500/10 text-amber-800",
  ok: "border-emerald-600/30 bg-emerald-600/10 text-emerald-800",
  muted: "border-border bg-secondary text-muted-foreground",
};

function errorText(e: unknown): string {
  return e instanceof ApiError || e instanceof Error ? e.message : "No se pudo completar la acción";
}

export function VetCarnet({ petId }: { petId: string }) {
  const { user } = useRouteContext({ from: "/_authenticated" });
  const audience = carnetAudience(user);
  const canConfirm = canConfirmDoses(user);
  const moduleOn = canOpenCarnet(user);
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>("dosis");
  const [adding, setAdding] = useState(false);

  const q = useQuery({
    queryKey: carnetQueryKey(petId, audience),
    queryFn: () => fetchCarnet(petId, audience),
    enabled: moduleOn,
    retry: false,
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: carnetQueryKey(petId, audience) });
    void qc.invalidateQueries({ queryKey: carnetPrintQueryKey(petId, audience) });
  };

  const backLink = (
    <Button asChild variant="outline" className="rounded-xl">
      <Link to="/panel/mascotas" search={{ tab: "fichas", alta: undefined, from: undefined }}>
        <ArrowLeft className="mr-2 h-4 w-4" /> Mascotas
      </Link>
    </Button>
  );

  // Módulo OFF (o 404 del backend): no hay carné documento. El texto libre de la ficha sigue siendo el mínimo.
  const unavailable = !moduleOn || (q.error instanceof ApiError && q.error.status === 404);

  return (
    <AppShell
      title="Carné de vacunas"
      subtitle={q.data ? q.data.pet.name : unavailable ? "No disponible" : "Cargando…"}
      actions={backLink}
    >
      {unavailable ? (
        <Empty message="El carné de vacunas está disponible con el módulo Veterinaria. Mientras tanto podés anotar las vacunas en la ficha de la mascota." />
      ) : q.isLoading ? (
        <div className="flex justify-center py-16 text-muted-foreground" role="status">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Cargando carné…
        </div>
      ) : q.error ? (
        <Empty message={errorText(q.error)} />
      ) : q.data ? (
        <div className="mx-auto max-w-3xl space-y-5">
          <Passport data={q.data} petId={petId} audience={audience} />

          <div role="group" aria-label="Secciones del carné" className="flex flex-wrap gap-2">
            {(
              [
                ["dosis", "Dosis"],
                ["etiquetas", "Etiquetas"],
                ["avisos", "Avisos"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={tab === id}
                onClick={() => setTab(id)}
                className={cn(
                  "min-h-11 rounded-full px-5 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                  tab === id
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-foreground hover:bg-secondary/70",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === "dosis" ? (
            <DosesTab
              data={q.data}
              petId={petId}
              audience={audience}
              canConfirm={canConfirm}
              adding={adding}
              setAdding={setAdding}
              onChanged={refresh}
            />
          ) : null}
          {tab === "etiquetas" ? <LabelsTab data={q.data} petId={petId} audience={audience} /> : null}
          {tab === "avisos" ? <RemindersTab data={q.data} /> : null}
        </div>
      ) : null}
    </AppShell>
  );
}

// --------------------------------------------------------------------------- pasaporte (opción B)

function Passport({
  data,
  petId,
  audience,
}: {
  data: CarnetView;
  petId: string;
  audience: "owner" | "staff";
}) {
  const { pet, owners, summary } = data;
  const alert = summary.overdue > 0 ? "overdue" : summary.upcoming > 0 ? "upcoming" : null;
  const photo = resolveMediaUrl(pet.photo_url) || PET_PLACEHOLDER;
  const dl: [string, string][] = [
    ["Especie", [pet.species, pet.breed].filter(Boolean).join(" · ") || "—"],
    ["Color", pet.color || "—"],
    ["Sexo", pet.sex || "—"],
    [pet.life_date_kind === "birth" ? "Nacimiento" : "En casa desde", formatCarnetDate(pet.life_date)],
    ["Tutor(es)", owners.map((o) => o.name).filter(Boolean).join(" · ") || "—"],
    ["Alergias", pet.allergies || "Sin registros"],
  ];
  return (
    <section
      aria-labelledby="carnet-pet-name"
      className="relative overflow-hidden rounded-3xl p-5 text-white shadow-lift sm:p-6"
      style={{
        background:
          "linear-gradient(160deg, color-mix(in oklab, var(--primary) 55%, black) 0%, var(--primary) 100%)",
      }}
    >
      {alert ? (
        <span
          className="absolute right-4 top-4 -rotate-6 rounded-md border-2 border-white/80 px-2 py-0.5 text-xs font-bold uppercase tracking-wider"
          role="status"
        >
          {alert === "overdue" ? "Vencida" : "Próxima a vencer"}
        </span>
      ) : null}
      <div className="flex items-center gap-4">
        <img
          src={photo}
          alt=""
          className="h-20 w-20 shrink-0 rounded-2xl border-2 border-white/60 bg-white/20 object-cover"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).src = PET_PLACEHOLDER;
          }}
        />
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/80">
            Carné de vacunación
          </p>
          <h2 id="carnet-pet-name" className="truncate font-display text-3xl font-bold">
            {pet.name}
          </h2>
        </div>
      </div>
      <dl className="mt-4 grid gap-x-4 gap-y-1.5 text-sm sm:grid-cols-[7.5rem_minmax(0,1fr)]">
        {dl.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-white/70">{k}</dt>
            <dd className="min-w-0 break-words font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {data.can_print ? (
          <Button asChild variant="secondary" className="min-h-11 rounded-xl">
            <Link to="/panel/mascotas/carnet-impreso/$petId" params={{ petId }}>
              <Printer className="mr-2 h-4 w-4" /> Ver / imprimir carné
            </Link>
          </Button>
        ) : (
          <p className="text-xs text-white/80">
            El carné imprimible se habilita con la primera dosis confirmada por el veterinario.
          </p>
        )}
        {audience === "owner" ? (
          <p className="text-xs text-white/70">Presentar en recepción · no es certificado ICA.</p>
        ) : null}
      </div>
    </section>
  );
}

// --------------------------------------------------------------------------- dosis

function DosesTab({
  data,
  petId,
  audience,
  canConfirm,
  adding,
  setAdding,
  onChanged,
}: {
  data: CarnetView;
  petId: string;
  audience: "owner" | "staff";
  canConfirm: boolean;
  adding: boolean;
  setAdding: (v: boolean) => void;
  onChanged: () => void;
}) {
  const [pendingDelete, setPendingDelete] = useState<CarnetDose | null>(null);
  const del = useMutation({
    mutationFn: (id: string) => deleteCarnetDose(petId, id),
    onSuccess: () => {
      toast.success("Dosis eliminada");
      setPendingDelete(null);
      onChanged();
    },
    onError: (e) => toast.error(errorText(e)),
  });
  // Staff solo agrega si puede firmar (vet.write): el backend lo exige igual.
  const canAdd = audience === "owner" || canConfirm;

  return (
    <div className="space-y-3">
      {data.summary.pending_vet > 0 ? (
        <p className="rounded-2xl bg-secondary/70 px-4 py-3 text-sm text-muted-foreground">
          {data.summary.pending_vet} dosis esperan confirmación del veterinario y no salen en el carné impreso.
        </p>
      ) : null}

      {data.doses.length === 0 ? (
        <Empty message="Todavía no hay dosis en el carné." />
      ) : (
        <ul className="space-y-2">
          {data.doses.map((dose) => (
            <DoseRow
              key={dose.id}
              dose={dose}
              petId={petId}
              audience={audience}
              canConfirm={canConfirm}
              onDelete={() => setPendingDelete(dose)}
              onChanged={onChanged}
            />
          ))}
        </ul>
      )}

      {canAdd ? (
        adding ? (
          <AddDoseForm
            petId={petId}
            audience={audience}
            onDone={() => {
              setAdding(false);
              onChanged();
            }}
            onCancel={() => setAdding(false)}
          />
        ) : (
          <Button className="min-h-11 w-full rounded-xl" onClick={() => setAdding(true)}>
            <Plus className="mr-2 h-4 w-4" /> Agregar dosis
          </Button>
        )
      ) : null}

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(o) => !o && setPendingDelete(null)}
        title="¿Eliminar esta dosis?"
        description={pendingDelete ? `${pendingDelete.vaccine_name} · solo se pueden borrar las que no confirmó el veterinario.` : ""}
        pending={del.isPending}
        onConfirm={() => pendingDelete && del.mutate(pendingDelete.id)}
      />
    </div>
  );
}

function DoseRow({
  dose,
  petId,
  audience,
  canConfirm,
  onDelete,
  onChanged,
}: {
  dose: CarnetDose;
  petId: string;
  audience: "owner" | "staff";
  canConfirm: boolean;
  onDelete: () => void;
  onChanged: () => void;
}) {
  const meta = doseStatusMeta(dose);
  const confirmed = dose.validation_status === "vet_confirmed";
  const [tp, setTp] = useState("");
  const [confirming, setConfirming] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const confirm = useMutation({
    mutationFn: () => confirmCarnetDose(dose.id, tp),
    onSuccess: () => {
      toast.success("Dosis confirmada");
      setConfirming(false);
      onChanged();
    },
    onError: (e) => toast.error(errorText(e)),
  });
  const upload = useMutation({
    mutationFn: (file: File) => uploadCarnetLabel(petId, audience, dose.id, file),
    onSuccess: () => {
      toast.success("Etiqueta guardada");
      onChanged();
    },
    onError: (e) => toast.error(errorText(e)),
  });

  // Dueño: solo mientras no esté confirmada. Staff con vet.write: siempre.
  const canUpload = audience === "owner" ? !confirmed : canConfirm;

  return (
    <li className="card-soft grid gap-2 p-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold text-foreground">{dose.vaccine_name}</p>
          <p className="text-xs text-muted-foreground">
            {formatCarnetDate(dose.applied_on)}
            {dose.next_due_on ? ` → ${formatCarnetDate(dose.next_due_on)}` : ""}
            {dose.lot ? ` · lote ${dose.lot}` : ""}
          </p>
        </div>
        <span
          className={cn("shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium", TONE_CLASS[meta.tone])}
        >
          {meta.label}
        </span>
      </div>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {confirmed ? <BadgeCheck className="h-3.5 w-3.5 text-emerald-700" aria-hidden /> : null}
        {validationLabel(dose.validation_status)}
        {confirmed && dose.veterinarian_name ? ` · ${dose.veterinarian_name}` : ""}
        {confirmed && dose.veterinarian_tp ? ` (TP ${dose.veterinarian_tp})` : ""}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        {canUpload ? (
          <>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png"
              className="sr-only"
              aria-label={`Subir etiqueta de ${dose.vaccine_name}`}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                const err = labelFileError(file);
                if (err) return void toast.error(err);
                if (file) upload.mutate(file);
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11 rounded-xl"
              disabled={upload.isPending}
              onClick={() => fileRef.current?.click()}
            >
              {upload.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <ImagePlus className="mr-1.5 h-4 w-4" />}
              {dose.has_label ? "Reemplazar etiqueta" : "Subir etiqueta"}
            </Button>
          </>
        ) : null}
        {audience === "owner" && !confirmed ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="min-h-11 rounded-xl text-destructive"
            aria-label={`Eliminar dosis ${dose.vaccine_name}`}
            onClick={onDelete}
          >
            <Trash2 className="mr-1.5 h-4 w-4" /> Eliminar
          </Button>
        ) : null}
        {audience === "staff" && canConfirm && !confirmed ? (
          confirming ? (
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                confirm.mutate();
              }}
            >
              <div>
                <Label htmlFor={`tp-${dose.id}`} className="text-xs">
                  Tarjeta profesional (TP)
                </Label>
                <Input
                  id={`tp-${dose.id}`}
                  value={tp}
                  onChange={(e) => setTp(e.target.value)}
                  maxLength={40}
                  className="min-h-11 w-44 rounded-xl"
                  autoComplete="off"
                />
              </div>
              <Button type="submit" className="min-h-11 rounded-xl" disabled={confirm.isPending || tp.trim().length < 3}>
                Confirmar
              </Button>
              <Button type="button" variant="ghost" className="min-h-11 rounded-xl" onClick={() => setConfirming(false)}>
                Cancelar
              </Button>
            </form>
          ) : (
            <Button type="button" size="sm" className="min-h-11 rounded-xl" onClick={() => setConfirming(true)}>
              <BadgeCheck className="mr-1.5 h-4 w-4" /> Confirmar como MV
            </Button>
          )
        ) : null}
      </div>
    </li>
  );
}

function AddDoseForm({
  petId,
  audience,
  onDone,
  onCancel,
}: {
  petId: string;
  audience: "owner" | "staff";
  onDone: () => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<DoseForm>(EMPTY_DOSE_FORM);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const today = todayBogotaIso();
  const set = (k: keyof DoseForm) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = useMutation({
    mutationFn: async () => {
      const created = await addCarnetDose(petId, audience, form);
      if (file) {
        try {
          await uploadCarnetLabel(petId, audience, created.id, file);
        } catch (e) {
          // La dosis ya existe: no la dejamos en el aire, avisamos y se puede reintentar desde la fila.
          toast.warning(`Dosis guardada, pero la etiqueta falló: ${errorText(e)}`);
        }
      }
      return created;
    },
    onSuccess: () => {
      toast.success(audience === "owner" ? "Dosis registrada · pendiente de confirmación del veterinario" : "Dosis confirmada");
      onDone();
    },
    onError: (e) => setError(errorText(e)),
  });

  return (
    <form
      className="card-soft grid gap-3 p-4 sm:grid-cols-2"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const problem =
          validateDoseForm(form, { today, requireTp: audience === "staff" }) ??
          (file ? labelFileError(file) : null);
        setError(problem);
        if (!problem) save.mutate();
      }}
    >
      <div className="sm:col-span-2">
        <Label htmlFor="dose-name">Vacuna</Label>
        <Input id="dose-name" value={form.vaccine_name} onChange={set("vaccine_name")} maxLength={120} className="min-h-11 rounded-xl" />
      </div>
      <div>
        <Label htmlFor="dose-applied">Fecha de aplicación</Label>
        <Input id="dose-applied" type="date" max={today} value={form.applied_on} onChange={set("applied_on")} className="min-h-11 rounded-xl" />
      </div>
      <div>
        <Label htmlFor="dose-next">Próxima dosis (opcional)</Label>
        <Input id="dose-next" type="date" min={form.applied_on || undefined} value={form.next_due_on} onChange={set("next_due_on")} className="min-h-11 rounded-xl" />
      </div>
      <div>
        <Label htmlFor="dose-lot">Lote (opcional)</Label>
        <Input id="dose-lot" value={form.lot} onChange={set("lot")} maxLength={60} className="min-h-11 rounded-xl" autoComplete="off" />
      </div>
      {audience === "staff" ? (
        <div>
          <Label htmlFor="dose-tp">Tu tarjeta profesional (TP)</Label>
          <Input id="dose-tp" value={form.veterinarian_tp} onChange={set("veterinarian_tp")} maxLength={40} className="min-h-11 rounded-xl" autoComplete="off" />
        </div>
      ) : null}
      <div className="sm:col-span-2">
        <Label htmlFor="dose-label">Foto de la etiqueta del frasco (opcional · JPG o PNG)</Label>
        <Input
          id="dose-label"
          type="file"
          accept="image/jpeg,image/png"
          className="min-h-11 rounded-xl"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
      </div>
      {error ? (
        <p className="text-sm text-destructive sm:col-span-2" role="alert">
          {error}
        </p>
      ) : null}
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" className="min-h-11 rounded-xl" disabled={save.isPending}>
          {save.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Guardar dosis
        </Button>
        <Button type="button" variant="ghost" className="min-h-11 rounded-xl" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

// --------------------------------------------------------------------------- etiquetas

function LabelsTab({
  data,
  petId,
  audience,
}: {
  data: CarnetView;
  petId: string;
  audience: "owner" | "staff";
}) {
  const withLabel = data.doses.filter((d) => d.has_label);
  if (!withLabel.length) {
    return <Empty message="Todavía no hay fotos de etiquetas. Subilas desde la pestaña Dosis." />;
  }
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {withLabel.map((d) => (
        <LabelCard key={d.id} dose={d} petId={petId} audience={audience} />
      ))}
    </ul>
  );
}

function LabelCard({
  dose,
  petId,
  audience,
}: {
  dose: CarnetDose;
  petId: string;
  audience: "owner" | "staff";
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  const load = async () => {
    setState("loading");
    try {
      const blob = await fetchCarnetLabelBlob(petId, audience, dose.id);
      setUrl(URL.createObjectURL(blob));
      setState("idle");
    } catch {
      setState("error");
    }
  };

  return (
    <li className="card-soft p-4">
      <p className="truncate font-semibold">{dose.vaccine_name}</p>
      <p className="text-xs text-muted-foreground">{formatCarnetDate(dose.applied_on)}</p>
      {url ? (
        <img src={url} alt={`Etiqueta del frasco de ${dose.vaccine_name}`} className="mt-3 max-h-72 w-full rounded-xl object-contain" />
      ) : (
        <Button type="button" variant="outline" className="mt-3 min-h-11 rounded-xl" onClick={() => void load()} disabled={state === "loading"}>
          {state === "loading" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          {state === "error" ? "No se pudo cargar · reintentar" : "Ver etiqueta"}
        </Button>
      )}
    </li>
  );
}

// --------------------------------------------------------------------------- avisos

function RemindersTab({ data }: { data: CarnetView }) {
  const overdue = data.doses.filter((d) => d.status === "overdue");
  return (
    <div className="space-y-3">
      <p className="rounded-2xl bg-secondary/70 px-4 py-3 text-sm text-muted-foreground">
        Te avisamos dentro de la app a los <strong>30, 15, 7 y 0 días</strong> antes de cada próxima dosis (hora de
        Bogotá).
      </p>
      {overdue.length ? (
        <ul className="space-y-2" aria-label="Dosis vencidas">
          {overdue.map((d) => (
            <li key={d.id} className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              <strong>{d.vaccine_name}</strong> · vencida el {formatCarnetDate(d.next_due_on)}
            </li>
          ))}
        </ul>
      ) : null}
      {data.reminders.length ? (
        <ul className="space-y-2" aria-label="Próximos vencimientos">
          {data.reminders.map((r) => (
            <li key={`${r.dose_id}-${r.window}`} className="card-soft flex items-center justify-between gap-3 px-4 py-3 text-sm">
              <span className="min-w-0 truncate">{reminderText(r)}</span>
              <span className="shrink-0 rounded-full bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-800">
                Aviso {r.window === 0 ? "día 0" : `${r.window} días`}
              </span>
            </li>
          ))}
        </ul>
      ) : !overdue.length ? (
        <Empty message="No hay avisos pendientes." />
      ) : null}
    </div>
  );
}
