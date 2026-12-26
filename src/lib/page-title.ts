// Título de pestaña: el nombre del negocio sale de Configuración, nunca del código.
// Solo lo escribe un efecto del cliente: en el servidor queda vacío y no se mezclan instalaciones.
let brand = "";
let tagline = "";

/** Guarda el nombre configurado. Devuelve true si cambió. */
export function setPageBrand(tradeName?: string | null, descriptor?: string | null): boolean {
  const nextBrand = tradeName?.trim() ?? "";
  const nextTagline = descriptor?.trim() ?? "";
  if (nextBrand === brand && nextTagline === tagline) return false;
  brand = nextBrand;
  tagline = nextTagline;
  return true;
}

export function pageTitle(section: string): string {
  return brand ? `${section} | ${brand}` : section;
}

export function homeTitle(): string {
  if (!brand) return "Inicio";
  return tagline ? `${brand} — ${tagline}` : brand;
}
