/**
 * Catálogo y renderer seguro de Ayuda (corte 9, opción A).
 * Docs versionados en `docs/flujos/`; allowlist de slugs (sin fetch dinámico).
 */

import type { ReactNode } from "react";
import { createElement, Fragment } from "react";

import hotelOcupacion from "../../docs/flujos/hotel-ocupacion-checkout.md?raw";
import hotelTarifas from "../../docs/flujos/hotel-tarifas-planes.md?raw";
import rutasFlota from "../../docs/flujos/rutas-flota.md?raw";
import clienteMisServicios from "../../docs/flujos/cliente-mis-servicios.md?raw";

export const AYUDA_PATH = "/panel/ayuda";

export type HelpFlujo = {
  slug: string;
  title: string;
  summary: string;
  body: string;
};

/** Allowlist fija: solo estos slugs cargan cuerpo. */
export const HELP_FLUJOS: readonly HelpFlujo[] = [
  {
    slug: "hotel-ocupacion-checkout",
    title: "Hotel: ocupación, ingreso y egreso",
    summary: "Reservar, check-in, diario colegio y folio al egresar.",
    body: hotelOcupacion,
  },
  {
    slug: "hotel-tarifas-planes",
    title: "Hotel: tarifas, planes colegio y reglas",
    summary: "Tarifario admin, planes mensuales y 7ª noche / multi-mascota.",
    body: hotelTarifas,
  },
  {
    slug: "rutas-flota",
    title: "Rutas y flota",
    summary: "Recorridos del día, WhatsApp/Maps, conductores y pico y placa demo.",
    body: rutasFlota,
  },
  {
    slug: "cliente-mis-servicios",
    title: "Cliente: Mis servicios y carné",
    summary: "Timeline del dueño, traslado y carné de vacunas.",
    body: clienteMisServicios,
  },
] as const;

const SLUG_SET = new Set(HELP_FLUJOS.map((f) => f.slug));

export function isHelpSlug(value: string | undefined | null): boolean {
  return Boolean(value && SLUG_SET.has(value));
}

export function getHelpFlujo(slug: string | undefined | null): HelpFlujo | null {
  if (!slug || !SLUG_SET.has(slug)) return null;
  return HELP_FLUJOS.find((f) => f.slug === slug) ?? null;
}

export function escapeHelpText(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Solo https externos o rutas internas /panel/… */
export function isSafeHelpHref(href: string): boolean {
  const t = href.trim();
  if (!t) return false;
  if (t.startsWith("/panel/") || t === "/panel") return !t.includes("://") && !t.includes("\\");
  try {
    const u = new URL(t);
    return u.protocol === "https:";
  } catch {
    return false;
  }
}

type InlinePart = { type: "text"; text: string } | { type: "link"; href: string; text: string } | { type: "strong"; text: string };

function parseInline(line: string): InlinePart[] {
  const parts: InlinePart[] = [];
  const re = /(\[([^\]]+)\]\(([^)]+)\))|(\*\*([^*]+)\*\*)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    if (m.index > last) parts.push({ type: "text", text: line.slice(last, m.index) });
    if (m[1]) {
      parts.push({ type: "link", text: m[2], href: m[3].trim() });
    } else if (m[4]) {
      parts.push({ type: "strong", text: m[5] });
    }
    last = m.index + m[0].length;
  }
  if (last < line.length) parts.push({ type: "text", text: line.slice(last) });
  return parts.length ? parts : [{ type: "text", text: line }];
}

function renderInline(line: string, keyPrefix: string): ReactNode[] {
  return parseInline(line).map((p, i) => {
    const key = `${keyPrefix}-${i}`;
    if (p.type === "text") return escapeHelpText(p.text);
    if (p.type === "strong") {
      return createElement("strong", { key }, escapeHelpText(p.text));
    }
    if (!isSafeHelpHref(p.href)) {
      return escapeHelpText(p.text);
    }
    const external = p.href.startsWith("https://");
    return createElement(
      "a",
      {
        key,
        href: p.href,
        className: "text-primary underline-offset-2 hover:underline focus-visible:underline",
        ...(external
          ? { target: "_blank", rel: "noopener noreferrer" }
          : {}),
      },
      escapeHelpText(p.text),
    );
  });
}

/**
 * Subset MD → React (sin HTML crudo). `#` del doc se demote a h2 (el AppShell ya es h1).
 */
/** Quita el primer `# título` del MD: la página ya muestra `doc.title` como h2. */
export function stripLeadingH1(source: string): string {
  return source.replace(/^\uFEFF?#\s+[^\n]+\n+/, "");
}

export function renderHelpMarkdown(source: string): ReactNode {
  const lines = stripLeadingH1(source).replace(/\r\n/g, "\n").split("\n");
  const nodes: ReactNode[] = [];
  let i = 0;
  let key = 0;
  while (i < lines.length) {
    const line = lines[i] ?? "";
    if (!line.trim()) {
      i += 1;
      continue;
    }
    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      // Demote: MD # → h3 aquí (h2 = título de página); ## → h3, ### → h4
      const tag = level <= 2 ? "h3" : "h4";
      const cls =
        tag === "h3"
          ? "mt-5 scroll-mt-28 font-display text-lg font-semibold text-foreground first:mt-0"
          : "mt-4 scroll-mt-28 text-base font-semibold text-foreground";
      nodes.push(
        createElement(tag, { key: key++, className: cls }, ...renderInline(heading[2], `h-${key}`)),
      );
      i += 1;
      continue;
    }
    if (/^[-*]\s+/.test(line)) {
      const items: ReactNode[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i] ?? "")) {
        const itemText = (lines[i] ?? "").replace(/^[-*]\s+/, "");
        items.push(
          createElement(
            "li",
            { key: `li-${key}-${items.length}`, className: "min-h-6" },
            ...renderInline(itemText, `li-${key}-${items.length}`),
          ),
        );
        i += 1;
      }
      nodes.push(
        createElement(
          "ul",
          { key: key++, className: "my-3 list-disc space-y-1 pl-5 text-foreground" },
          ...items,
        ),
      );
      continue;
    }
    if (/^\d+\.\s+/.test(line)) {
      const items: ReactNode[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i] ?? "")) {
        const itemText = (lines[i] ?? "").replace(/^\d+\.\s+/, "");
        items.push(
          createElement(
            "li",
            { key: `oli-${key}-${items.length}`, className: "min-h-6" },
            ...renderInline(itemText, `oli-${key}-${items.length}`),
          ),
        );
        i += 1;
      }
      nodes.push(
        createElement(
          "ol",
          { key: key++, className: "my-3 list-decimal space-y-1 pl-5 text-foreground" },
          ...items,
        ),
      );
      continue;
    }
    nodes.push(
      createElement(
        "p",
        { key: key++, className: "my-3 text-sm leading-relaxed text-foreground" },
        ...renderInline(line, `p-${key}`),
      ),
    );
    i += 1;
  }
  return createElement(Fragment, null, ...nodes);
}
