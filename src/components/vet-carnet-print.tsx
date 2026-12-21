import { Link, useRouteContext } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Loader2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ApiError, resolveMediaUrl } from "@/lib/api";
import {
  canOpenCarnet,
  carnetAudience,
  carnetPrintQueryKey,
  chunk,
  crestInitials,
  fetchCarnetPrint,
  formatCarnetDate,
  formatStampDate,
  type CarnetPrint,
} from "@/lib/vet-carnet";

const PET_PLACEHOLDER = "/images/kira-face-grey.png";
const STAMPS_PER_PANEL = 4;

/**
 * Carné imprimible. Elegida A+B (odd/tasks/carnet-folleto-mocks/opcion-elegida-hibrido.html):
 * portada A (nombre comercial del tenant) + hoja titular + hojas de sellos de B. Acordeón ~90×140 mm.
 * Branding (logo, nombre, color) viene de `business_settings`; el color usa el tema vigente (--primary).
 * No se dibuja la franja MRZ del mock: era decorativa y sugeriría un documento oficial que no es.
 */
export function VetCarnetPrint({ petId }: { petId: string }) {
  const { user } = useRouteContext({ from: "/_authenticated" });
  const audience = carnetAudience(user);
  const moduleOn = canOpenCarnet(user);
  const q = useQuery({
    queryKey: carnetPrintQueryKey(petId, audience),
    queryFn: () => fetchCarnetPrint(petId, audience),
    enabled: moduleOn,
    retry: false,
  });
  const unavailable = !moduleOn || (q.error instanceof ApiError && q.error.status === 404);

  return (
    <div className="carnet-print-root min-h-screen bg-stone-300 py-4 text-stone-900">
      <style>{PRINT_CSS}</style>
      <div className="no-print mx-auto mb-4 flex max-w-3xl flex-wrap items-center gap-2 px-3">
        <Button asChild variant="outline" className="min-h-11 rounded-xl bg-white">
          <Link to="/panel/mascotas/carnet/$petId" params={{ petId }}>
            <ArrowLeft className="mr-2 h-4 w-4" /> Volver al carné
          </Link>
        </Button>
        <Button
          type="button"
          className="min-h-11 rounded-xl"
          disabled={!q.data || q.data.doses.length === 0}
          onClick={() => window.print()}
        >
          <Printer className="mr-2 h-4 w-4" /> Imprimir
        </Button>
        <p className="text-xs text-stone-700">Plegado acordeón ~90×140 mm · hoja A4 horizontal.</p>
      </div>

      {unavailable ? (
        <p className="no-print mx-auto max-w-xl rounded-2xl bg-white p-6 text-center text-sm">
          El carné de vacunas está disponible con el módulo Veterinaria.
        </p>
      ) : q.isLoading ? (
        <p className="no-print flex justify-center py-12" role="status">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Preparando carné…
        </p>
      ) : q.error ? (
        <p className="no-print mx-auto max-w-xl rounded-2xl bg-white p-6 text-center text-sm" role="alert">
          {q.error instanceof Error ? q.error.message : "No se pudo cargar el carné"}
        </p>
      ) : q.data ? (
        <Booklet data={q.data} />
      ) : null}
    </div>
  );
}

function Booklet({ data }: { data: CarnetPrint }) {
  const { branding, pet, owners, doses } = data;
  const org = branding.trade_name || branding.brand_name || branding.short_name || "Carné de vacunación";
  const logo = branding.logo_url ? resolveMediaUrl(branding.logo_url) : "";
  const primary = owners.find((o) => o.link_role === "primary") ?? owners[0];
  const others = owners.filter((o) => o !== primary);
  const sheets = chunk(doses, STAMPS_PER_PANEL);
  const photo = resolveMediaUrl(pet.photo_url) || PET_PLACEHOLDER;
  const meta = [pet.species, pet.breed, pet.color].filter(Boolean).join(" · ");

  return (
    <>
      {data.excluded_unconfirmed > 0 ? (
        <p className="no-print mx-auto mb-3 max-w-3xl rounded-2xl bg-amber-100 px-4 py-3 text-sm text-amber-900" role="status">
          {data.excluded_unconfirmed} dosis pendientes de confirmación del veterinario no se imprimen.
        </p>
      ) : null}
      {doses.length === 0 ? (
        <p className="no-print mx-auto max-w-xl rounded-2xl bg-white p-6 text-center text-sm" role="status">
          Todavía no hay dosis confirmadas por el veterinario. El carné oficial se imprime con la primera.
        </p>
      ) : null}

      <div className="carnet-stage" aria-label={`Carné de ${pet.name}`}>
        {/* Portada A */}
        <section className="carnet-panel carnet-cover">
          <div className="carnet-crest">
            {logo ? <img src={logo} alt="" className="h-full w-full rounded-full object-cover" /> : crestInitials(branding.short_name || org)}
          </div>
          <div>
            <p className="carnet-org">{org}</p>
            <h1 className="carnet-title">CARNÉ</h1>
            <p className="carnet-doc">Vacunación animal</p>
          </div>
          <div>
            <p className="carnet-pet">{pet.name.toUpperCase()}</p>
            <p className="carnet-meta">{meta || "—"}</p>
            {branding.city ? <p className="carnet-meta">{branding.city}</p> : null}
          </div>
        </section>

        {/* Titular (B) */}
        <section className="carnet-panel">
          <h2 className="carnet-h2">Titular</h2>
          <div className="carnet-id">
            <img src={photo} alt={`Foto de ${pet.name}`} className="carnet-photo" onError={(e) => ((e.currentTarget as HTMLImageElement).src = PET_PLACEHOLDER)} />
            <dl className="carnet-dl">
              <dt>Nombre</dt>
              <dd>{pet.name}</dd>
              <dt>Raza</dt>
              <dd>
                {pet.breed || pet.species || "—"}
                {pet.sex ? ` · ${pet.sex}` : ""}
              </dd>
              <dt>Color</dt>
              <dd>{pet.color || "—"}</dd>
              <dt>Nac.</dt>
              <dd>{formatCarnetDate(pet.birth_date)}</dd>
              <dt>Tutor</dt>
              <dd>{primary?.name || "—"}</dd>
              <dt>Cel.</dt>
              <dd>{primary?.phone || "—"}</dd>
              {others.map((o) => (
                <div key={o.name} className="contents">
                  <dt>Co-tutor</dt>
                  <dd>{o.name}</dd>
                </div>
              ))}
            </dl>
          </div>
          {pet.allergies ? <span className="carnet-chip">Alergias: {pet.allergies}</span> : null}
          <span className="carnet-page">02</span>
        </section>

        {/* Sellos de dosis (B), 4 por hoja */}
        {(sheets.length ? sheets : [[]]).map((sheet, i) => (
          <section className="carnet-panel" key={i}>
            <h2 className="carnet-h2">Sellos de dosis</h2>
            <div className="carnet-stamps">
              {sheet.map((d, j) => (
                <div className="carnet-stamp" key={`${d.vaccine_name}-${d.applied_on}-${j}`}>
                  <div className="v">{d.vaccine_name}</div>
                  <div className="d">
                    {formatStampDate(d.applied_on)}
                    {d.next_due_on ? ` → ${formatStampDate(d.next_due_on)}` : ""}
                  </div>
                  <div className="l">
                    {d.lot ? `Lote ${d.lot}` : "Sin lote"}
                    {d.veterinarian_name ? ` · MV ${d.veterinarian_name}` : ""}
                    {d.veterinarian_tp ? ` · TP ${d.veterinarian_tp}` : ""}
                  </div>
                </div>
              ))}
              {sheet.length < STAMPS_PER_PANEL ? <div className="carnet-stamp empty">próxima dosis</div> : null}
            </div>
            {i === Math.max(sheets.length - 1, 0) ? (
              <>
                <div className="carnet-sign">Tutor · firma / sello clínica</div>
                <p className="carnet-fine">{data.disclaimer}</p>
                <p className="carnet-fine">Emitido {formatCarnetDate(data.generated_on)}</p>
              </>
            ) : null}
            <span className="carnet-page">{String(3 + i).padStart(2, "0")}</span>
          </section>
        ))}
      </div>
    </>
  );
}

const PRINT_CSS = `
.carnet-stage { display: flex; flex-wrap: wrap; justify-content: center; max-width: 100%; margin: 0 auto;
  filter: drop-shadow(0 10px 22px rgba(28,25,23,.22)); }
.carnet-panel { width: 90mm; min-height: 140mm; background: #faf6f1; border: 1px solid #44403c; border-right: 0;
  padding: 5.5mm; position: relative; box-sizing: border-box; font-size: 9.5pt; line-height: 1.25; }
.carnet-panel:last-child { border-right: 1px solid #44403c; }
.carnet-cover { background: radial-gradient(ellipse at 50% 28%, rgba(212,175,55,.14), transparent 55%),
  linear-gradient(160deg, color-mix(in oklab, var(--primary) 55%, black) 0%, var(--primary) 100%);
  color: #fef3c7; display: flex; flex-direction: column; align-items: center; justify-content: space-between;
  text-align: center; padding: 8mm 6mm; }
.carnet-crest { width: 22mm; height: 22mm; border-radius: 50%; border: 1.5px solid #d4af37; display: flex;
  align-items: center; justify-content: center; font-size: .75rem; font-weight: 800; letter-spacing: .04em;
  color: #d4af37; margin-top: 2mm; overflow: hidden; }
.carnet-org { font-size: .58rem; letter-spacing: .12em; text-transform: uppercase; margin: 1rem 0 0; max-width: 70mm; line-height: 1.35; }
.carnet-title { margin: .35rem 0 0; font-size: 1.05rem; font-weight: 800; color: #fff; letter-spacing: .04em; }
.carnet-doc { margin: .25rem 0 0; font-size: .58rem; letter-spacing: .12em; text-transform: uppercase; color: #fde68a; }
.carnet-pet { margin: 0; font-size: 1rem; font-weight: 700; color: #fff; }
.carnet-meta { margin: .2rem 0 0; font-size: .58rem; opacity: .85; }
.carnet-h2 { margin: 0 0 .35rem; font-size: .58rem; text-transform: uppercase; letter-spacing: .08em;
  color: var(--primary); border-bottom: 1px solid #e7e5e4; padding-bottom: .2rem; }
.carnet-id { display: grid; grid-template-columns: 22mm 1fr; gap: .4rem; }
.carnet-photo { width: 22mm; height: 28mm; border: 1px solid #d6d3d1; background: #fff; object-fit: cover; }
.carnet-dl { margin: 0; font-size: .62rem; display: grid; grid-template-columns: 4.2rem 1fr; gap: .08rem .2rem; }
.carnet-dl dt { color: #78716c; font-size: .55rem; text-transform: uppercase; }
.carnet-dl dd { margin: 0; font-weight: 650; overflow-wrap: anywhere; }
.carnet-chip { display: inline-block; margin-top: .35rem; font-size: .55rem; font-weight: 700; background: #fff7ed;
  color: #c2410c; padding: .1rem .3rem; border-radius: 999px; }
.carnet-stamps { display: grid; grid-template-columns: 1fr 1fr; gap: .4rem; }
.carnet-stamp { border: 2px dashed var(--primary); border-radius: .35rem; padding: .35rem; min-height: 26mm;
  transform: rotate(-2deg); background: rgba(0,0,0,.025); }
.carnet-stamp:nth-child(even) { transform: rotate(1.5deg); border-color: #b45309; }
.carnet-stamp .v { font-size: .62rem; font-weight: 800; color: var(--primary); text-transform: uppercase; overflow-wrap: anywhere; }
.carnet-stamp:nth-child(even) .v { color: #b45309; }
.carnet-stamp .d { font-size: .55rem; margin-top: .2rem; }
.carnet-stamp .l { font-size: .5rem; color: #78716c; margin-top: .15rem; overflow-wrap: anywhere; }
.carnet-stamp.empty { border-style: dotted; opacity: .55; display: flex; align-items: center; justify-content: center;
  font-size: .5rem; color: #a8a29e; transform: none; }
.carnet-sign { margin-top: .45rem; border-top: 1px solid #1c1917; padding-top: .1rem; font-size: .5rem; }
.carnet-fine { font-size: .48rem; color: #78716c; margin: .3rem 0 0; }
.carnet-page { position: absolute; bottom: 3mm; right: 4mm; font-size: .5rem; color: #a8a29e; font-family: ui-monospace, monospace; }
@media (max-width: 900px) { .carnet-panel { width: 100%; max-width: 90mm; border-right: 1px solid #44403c; } }
@page { size: A4 landscape; margin: 8mm; }
@media print {
  .no-print { display: none !important; }
  .carnet-print-root { background: #fff !important; padding: 0 !important; }
  .carnet-stage { filter: none; justify-content: flex-start; }
  .carnet-panel { break-inside: avoid; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .carnet-cover { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}
`;
