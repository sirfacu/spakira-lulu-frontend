import { useEffect, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { SectionCard } from "@/components/ui-kit";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  getBusinessSettings,
  patchBusinessSettings,
  type BusinessSettings,
} from "@/lib/spa-queries";
import { parseVatRate, VAT_DEFAULT_RATE } from "@/lib/vat";
import {
  LEGAL_NAME_MAX,
  normalizeInstagram,
  normalizeTaxId,
  validateIssuer,
  vatChoiceFromApi,
  vatChoiceToApi,
  type IssuerErrors,
  type VatChoice,
} from "@/lib/invoice-issuer";

/** Configuración → General: datos del emisor que imprime el comprobante PDF (solo admin). */
export function ConfigInvoiceIssuerPanel() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["business-settings"], queryFn: getBusinessSettings });
  const [legalName, setLegalName] = useState("");
  const [taxId, setTaxId] = useState("");
  const [instagram, setInstagram] = useState("");
  const [vat, setVat] = useState<VatChoice>("");
  const [vatRate, setVatRate] = useState(String(VAT_DEFAULT_RATE));
  const [pricesIncludeVat, setPricesIncludeVat] = useState(false);
  const [errors, setErrors] = useState<IssuerErrors>({});
  const hydrated = useRef(false);

  const hydrate = (data: BusinessSettings) => {
    setLegalName(data.legal_name || "");
    setTaxId(data.tax_id || "");
    setInstagram(data.instagram || "");
    setVat(vatChoiceFromApi(data.vat_responsible));
    setVatRate(rateInputValue(data.vat_rate));
    setPricesIncludeVat(data.prices_include_vat === true);
  };

  useEffect(() => {
    if (!q.data || hydrated.current) return;
    hydrate(q.data);
    hydrated.current = true;
  }, [q.data]);

  const saveMut = useMutation({
    mutationFn: () =>
      patchBusinessSettings({
        legal_name: legalName.trim(),
        tax_id: normalizeTaxId(taxId) ?? "",
        instagram: normalizeInstagram(instagram) ?? "",
        vat_responsible: vatChoiceToApi(vat),
        ...(vat === "yes"
          ? { vat_rate: parseVatRate(vatRate), prices_include_vat: pricesIncludeVat }
          : {}),
      }),
    onSuccess: async (data) => {
      toast.success("Datos del emisor actualizados");
      hydrate(data);
      await qc.invalidateQueries({ queryKey: ["business-settings"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const submit = () => {
    const next = validateIssuer({ legalName, taxId, instagram, vat, vatRate });
    setErrors(next);
    const firstKey = Object.keys(next)[0];
    if (firstKey) {
      document.getElementById(`issuer-${firstKey}`)?.focus();
      return;
    }
    saveMut.mutate();
  };
  const ready = Boolean(q.data);

  const field = (id: keyof IssuerErrors) => ({
    "aria-invalid": errors[id] ? true : undefined,
    "aria-describedby": errors[id] ? `issuer-${id}-error` : `issuer-${id}-hint`,
  });

  return (
    <SectionCard title="Datos del emisor e IVA">
      <p className="mb-4 text-sm text-muted-foreground">
        Salen en el comprobante que recibe el cliente al cerrar un servicio. Lo que dejes vacío no
        se imprime. Nombre, dirección, WhatsApp y correo se toman de Identidad y de la sede.
      </p>
      {q.isError ? (
        <div
          role="alert"
          className="mb-4 flex flex-wrap items-center gap-3 text-sm text-destructive"
        >
          No se pudieron cargar los datos guardados.
          <Button type="button" variant="outline" size="sm" onClick={() => void q.refetch()}>
            Reintentar
          </Button>
        </div>
      ) : null}
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        noValidate
      >
        <fieldset disabled={!ready} className="contents">
          <div className="space-y-2">
            <Label htmlFor="issuer-legalName">Titular o razón social</Label>
            <Input
              id="issuer-legalName"
              value={legalName}
              onChange={(e) => setLegalName(e.target.value)}
              maxLength={LEGAL_NAME_MAX}
              autoComplete="organization"
              className="h-11 rounded-xl"
              {...field("legalName")}
            />
            <FieldNote id="legalName" error={errors.legalName}>
              Persona natural: el nombre del titular como figura en el RUT.
            </FieldNote>
          </div>
          <div className="space-y-2">
            <Label htmlFor="issuer-taxId">NIT</Label>
            <Input
              id="issuer-taxId"
              value={taxId}
              onChange={(e) => setTaxId(e.target.value)}
              maxLength={30}
              inputMode="numeric"
              autoComplete="off"
              spellCheck={false}
              className="h-11 rounded-xl"
              placeholder="900.123.456-7…"
              {...field("taxId")}
            />
            <FieldNote id="taxId" error={errors.taxId}>
              Con el dígito de verificación (DV) después del guion.
            </FieldNote>
          </div>
          <div className="space-y-2">
            <Label htmlFor="issuer-instagram">Instagram</Label>
            <Input
              id="issuer-instagram"
              value={instagram}
              onChange={(e) => setInstagram(e.target.value)}
              maxLength={120}
              autoComplete="off"
              spellCheck={false}
              className="h-11 rounded-xl"
              placeholder="usuario…"
              {...field("instagram")}
            />
            <FieldNote id="instagram" error={errors.instagram}>
              Podés pegar @usuario o el enlace del perfil; se guarda solo el usuario.
            </FieldNote>
          </div>
          <div className="space-y-2">
            <Label htmlFor="issuer-vat">Responsabilidad de IVA</Label>
            <select
              id="issuer-vat"
              value={vat}
              onChange={(e) => setVat(e.target.value as VatChoice)}
              aria-describedby="issuer-vat-hint"
              className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">Sin indicar</option>
              <option value="no">No responsable de IVA</option>
              <option value="yes">Responsable de IVA</option>
            </select>
            <p id="issuer-vat-hint" className="text-xs text-muted-foreground">
              Según el RUT. Si sos responsable, el IVA se cobra en todo lo que se vende (servicios,
              productos, hotel y veterinaria).
            </p>
          </div>
          {vat === "yes" ? (
            <fieldset className="grid gap-4 rounded-2xl border border-border p-4">
              <legend className="px-1 text-sm font-medium">IVA en las ventas</legend>
              <div className="space-y-2">
                <Label htmlFor="issuer-vatRate">Tarifa (%)</Label>
                <Input
                  id="issuer-vatRate"
                  value={vatRate}
                  onChange={(e) => setVatRate(e.target.value)}
                  inputMode="decimal"
                  autoComplete="off"
                  spellCheck={false}
                  className="h-11 max-w-32 rounded-xl tabular-nums"
                  {...field("vatRate")}
                />
                <FieldNote id="vatRate" error={errors.vatRate}>
                  Hoy la tarifa general es 19 %.
                </FieldNote>
              </div>
              <div className="flex items-start gap-3">
                <Switch
                  id="issuer-pricesIncludeVat"
                  checked={pricesIncludeVat}
                  onCheckedChange={setPricesIncludeVat}
                  aria-describedby="issuer-pricesIncludeVat-hint"
                />
                <div className="space-y-1">
                  <Label htmlFor="issuer-pricesIncludeVat">Los precios ya incluyen IVA</Label>
                  <p id="issuer-pricesIncludeVat-hint" className="text-xs text-muted-foreground">
                    {pricesIncludeVat
                      ? "Un baño de $68.000 se cobra $68.000 y el comprobante separa el IVA."
                      : "Un baño de $68.000 se cobra $68.000 + IVA. El IVA se calcula sobre el total con descuentos y canales electrónicos."}
                  </p>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Desde que guardás, el IVA se aplica a cada venta nueva; las anteriores no cambian.
              </p>
            </fieldset>
          ) : null}
        </fieldset>
        <Button type="submit" className="rounded-xl" disabled={!ready || saveMut.isPending}>
          {saveMut.isPending ? "Guardando…" : "Guardar datos del emisor"}
        </Button>
      </form>
    </SectionCard>
  );
}

function rateInputValue(rate: number | null | undefined): string {
  const n = Number(rate);
  if (rate == null || !Number.isFinite(n) || n <= 0) return String(VAT_DEFAULT_RATE);
  return String(n).replace(".", ",");
}

function FieldNote({
  id,
  error,
  children,
}: {
  id: keyof IssuerErrors;
  error: string | undefined;
  children: ReactNode;
}) {
  if (error) {
    return (
      <p id={`issuer-${id}-error`} role="alert" className="text-xs text-destructive">
        {error}
      </p>
    );
  }
  return (
    <p id={`issuer-${id}-hint`} className="text-xs text-muted-foreground">
      {children}
    </p>
  );
}
