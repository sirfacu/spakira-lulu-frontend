import { useEffect, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { SectionCard } from "@/components/ui-kit";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  getBusinessSettings,
  patchBusinessSettings,
  type BusinessSettings,
} from "@/lib/spa-queries";
import { parseVatRate, VAT_DEFAULT_RATE } from "@/lib/vat";
import {
  LEGAL_NAME_MAX,
  normalizeTaxId,
  parseDianRangeBound,
  validateDianPrep,
  validateIssuer,
  vatChoiceFromApi,
  vatChoiceToApi,
  type IssuerErrors,
  type VatChoice,
} from "@/lib/invoice-issuer";

const ISSUER_HINTS: Partial<Record<keyof IssuerErrors, string>> = {
  legalName: "Como figura en el RUT.",
  taxId: "Con dígito de verificación.",
};

/** Configuración → General: datos fiscales del comprobante PDF (solo admin). */
export function ConfigInvoiceIssuerPanel() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["business-settings"], queryFn: getBusinessSettings });
  const [legalName, setLegalName] = useState("");
  const [taxId, setTaxId] = useState("");
  const [vat, setVat] = useState<VatChoice>("");
  const [vatRate, setVatRate] = useState(String(VAT_DEFAULT_RATE));
  const [pricesIncludeVat, setPricesIncludeVat] = useState(false);
  const [dianPrep, setDianPrep] = useState(false);
  const [dianSplash, setDianSplash] = useState(false);
  const [dianResolution, setDianResolution] = useState("");
  const [dianPrefix, setDianPrefix] = useState("");
  const [dianRangeFrom, setDianRangeFrom] = useState("");
  const [dianRangeTo, setDianRangeTo] = useState("");
  const [dianValidFrom, setDianValidFrom] = useState("");
  const [dianValidTo, setDianValidTo] = useState("");
  const [errors, setErrors] = useState<IssuerErrors>({});
  const hydrated = useRef(false);

  const hydrate = (data: BusinessSettings) => {
    setLegalName(data.legal_name || "");
    setTaxId(data.tax_id || "");
    setVat(vatChoiceFromApi(data.vat_responsible));
    setVatRate(rateInputValue(data.vat_rate));
    setPricesIncludeVat(data.prices_include_vat === true);
    setDianPrep(data.dian_fe_prep === true);
    setDianResolution(data.dian_resolution_number || "");
    setDianPrefix(data.dian_prefix || "");
    setDianRangeFrom(data.dian_range_from != null ? String(data.dian_range_from) : "");
    setDianRangeTo(data.dian_range_to != null ? String(data.dian_range_to) : "");
    setDianValidFrom((data.dian_valid_from || "").slice(0, 10));
    setDianValidTo((data.dian_valid_to || "").slice(0, 10));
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
        vat_responsible: vatChoiceToApi(vat),
        ...(vat === "yes"
          ? { vat_rate: parseVatRate(vatRate), prices_include_vat: pricesIncludeVat }
          : {}),
        dian_fe_prep: dianPrep,
        ...(dianPrep
          ? {
              dian_resolution_number: dianResolution.trim(),
              dian_prefix: dianPrefix.trim(),
              dian_range_from: parseDianRangeBound(dianRangeFrom),
              dian_range_to: parseDianRangeBound(dianRangeTo),
              dian_valid_from: dianValidFrom,
              dian_valid_to: dianValidTo,
            }
          : {}),
      }),
    onSuccess: async (data) => {
      toast.success("Datos fiscales actualizados");
      hydrate(data);
      await qc.invalidateQueries({ queryKey: ["business-settings"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const submit = () => {
    const next = {
      ...validateIssuer({ legalName, taxId, vat, vatRate }),
      ...validateDianPrep({
        enabled: dianPrep,
        resolution: dianResolution,
        prefix: dianPrefix,
        rangeFrom: dianRangeFrom,
        rangeTo: dianRangeTo,
        validFrom: dianValidFrom,
        validTo: dianValidTo,
      }),
    };
    setErrors(next);
    const firstKey = Object.keys(next)[0];
    if (firstKey) {
      document.getElementById(`issuer-${firstKey}`)?.focus();
      return;
    }
    saveMut.mutate();
  };
  const ready = Boolean(q.data);

  const field = (id: keyof IssuerErrors) => {
    const hint = ISSUER_HINTS[id];
    return {
      "aria-invalid": errors[id] ? true : undefined,
      "aria-describedby": errors[id]
        ? `issuer-${id}-error`
        : hint
          ? `issuer-${id}-hint`
          : undefined,
    };
  };

  return (
    <SectionCard title="Datos Fiscales">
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
            <FieldNote id="legalName" error={errors.legalName} hint={ISSUER_HINTS.legalName} />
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
              placeholder="900.123.456-7"
              {...field("taxId")}
            />
            <FieldNote id="taxId" error={errors.taxId} hint={ISSUER_HINTS.taxId} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="issuer-vat">Responsabilidad de IVA</Label>
            <select
              id="issuer-vat"
              value={vat}
              onChange={(e) => setVat(e.target.value as VatChoice)}
              className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">Sin indicar</option>
              <option value="no">No responsable de IVA</option>
              <option value="yes">Responsable de IVA</option>
            </select>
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
                <FieldNote id="vatRate" error={errors.vatRate} />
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
                    {pricesIncludeVat ? "El total ya incluye IVA." : "Se suma el IVA al precio."}
                  </p>
                </div>
              </div>
            </fieldset>
          ) : null}
          <div className="flex items-start gap-3">
            <Switch
              id="issuer-dianPrep"
              checked={dianPrep}
              onCheckedChange={(on) => {
                if (on) {
                  setDianSplash(true);
                  return;
                }
                setDianPrep(false);
                setErrors((prev) => {
                  const next = { ...prev };
                  delete next.dianResolution;
                  delete next.dianPrefix;
                  delete next.dianRangeFrom;
                  delete next.dianRangeTo;
                  delete next.dianValidFrom;
                  delete next.dianValidTo;
                  return next;
                });
              }}
              aria-controls="issuer-dian-fields"
            />
            <Label htmlFor="issuer-dianPrep">Resolución DIAN</Label>
          </div>
          {dianPrep ? (
            <fieldset id="issuer-dian-fields" className="grid gap-4 rounded-2xl border border-border p-4">
              <legend className="px-1 text-sm font-medium">Resolución DIAN</legend>
              <div className="space-y-2">
                <Label htmlFor="issuer-dianResolution">Número de resolución</Label>
                <Input
                  id="issuer-dianResolution"
                  value={dianResolution}
                  onChange={(e) => setDianResolution(e.target.value)}
                  maxLength={40}
                  autoComplete="off"
                  spellCheck={false}
                  aria-required="true"
                  className="h-11 rounded-xl"
                  {...field("dianResolution")}
                />
                <FieldNote id="dianResolution" error={errors.dianResolution} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="issuer-dianPrefix">Prefijo</Label>
                <Input
                  id="issuer-dianPrefix"
                  value={dianPrefix}
                  onChange={(e) => setDianPrefix(e.target.value)}
                  maxLength={10}
                  autoComplete="off"
                  spellCheck={false}
                  aria-required="true"
                  className="h-11 max-w-40 rounded-xl"
                  {...field("dianPrefix")}
                />
                <FieldNote id="dianPrefix" error={errors.dianPrefix} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="issuer-dianRangeFrom">Rango desde</Label>
                <Input
                  id="issuer-dianRangeFrom"
                  value={dianRangeFrom}
                  onChange={(e) => setDianRangeFrom(e.target.value)}
                  inputMode="numeric"
                  autoComplete="off"
                  spellCheck={false}
                  aria-required="true"
                  className="h-11 rounded-xl tabular-nums"
                  {...field("dianRangeFrom")}
                />
                <FieldNote id="dianRangeFrom" error={errors.dianRangeFrom} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="issuer-dianRangeTo">Rango hasta</Label>
                <Input
                  id="issuer-dianRangeTo"
                  value={dianRangeTo}
                  onChange={(e) => setDianRangeTo(e.target.value)}
                  inputMode="numeric"
                  autoComplete="off"
                  spellCheck={false}
                  aria-required="true"
                  className="h-11 rounded-xl tabular-nums"
                  {...field("dianRangeTo")}
                />
                <FieldNote id="dianRangeTo" error={errors.dianRangeTo} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="issuer-dianValidFrom">Vigencia desde</Label>
                <Input
                  id="issuer-dianValidFrom"
                  type="date"
                  value={dianValidFrom}
                  onChange={(e) => setDianValidFrom(e.target.value)}
                  aria-required="true"
                  className="h-11 rounded-xl"
                  {...field("dianValidFrom")}
                />
                <FieldNote id="dianValidFrom" error={errors.dianValidFrom} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="issuer-dianValidTo">Vigencia hasta</Label>
                <Input
                  id="issuer-dianValidTo"
                  type="date"
                  value={dianValidTo}
                  onChange={(e) => setDianValidTo(e.target.value)}
                  aria-required="true"
                  className="h-11 rounded-xl"
                  {...field("dianValidTo")}
                />
                <FieldNote id="dianValidTo" error={errors.dianValidTo} />
              </div>
            </fieldset>
          ) : null}
        </fieldset>
        <Button type="submit" className="rounded-xl" disabled={!ready || saveMut.isPending}>
          {saveMut.isPending ? "Guardando…" : "Guardar datos fiscales"}
        </Button>
      </form>
      <Dialog open={dianSplash} onOpenChange={setDianSplash}>
        <DialogContent className="max-w-md rounded-3xl p-8">
          <div className="flex flex-col items-center text-center">
            <DialogTitle className="font-display text-2xl font-bold leading-snug text-primary">
              Factura electrónica en implementación
            </DialogTitle>
            <DialogDescription className="mt-3 text-sm leading-relaxed text-muted-foreground">
              Podés cargar la resolución DIAN. El cliente sigue recibiendo el comprobante de cierre.
            </DialogDescription>
            <div className="mt-7 flex w-full flex-col gap-2 sm:flex-row sm:justify-center">
              <Button
                type="button"
                className="rounded-xl"
                onClick={() => {
                  setDianPrep(true);
                  setDianSplash(false);
                }}
              >
                Cargar resolución
              </Button>
              <Button
                type="button"
                variant="outline"
                className="rounded-xl"
                onClick={() => setDianSplash(false)}
              >
                Cancelar
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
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
  hint,
}: {
  id: keyof IssuerErrors;
  error: string | undefined;
  hint?: ReactNode;
}) {
  if (error) {
    return (
      <p id={`issuer-${id}-error`} role="alert" className="text-xs text-destructive">
        {error}
      </p>
    );
  }
  if (!hint) return null;
  return (
    <p id={`issuer-${id}-hint`} className="text-xs text-muted-foreground">
      {hint}
    </p>
  );
}
