/** Texto de un campo de dinero es-CO ("80.000", "80.000,50") a número. `null` si no es válido. */
export function parseCopInput(value: string): number | null {
  const clean = value.replace(/[$\s]/g, "");
  if (!/^(\d+|\d{1,3}(\.\d{3})+)(,\d{1,2})?$/.test(clean)) return null;
  return Number(clean.replace(/\./g, "").replace(",", "."));
}

/** Valor inicial del campo, en el mismo formato que acepta `parseCopInput`. */
export function formatCopInput(value: number): string {
  return value.toLocaleString("es-CO", { maximumFractionDigits: 2 });
}
