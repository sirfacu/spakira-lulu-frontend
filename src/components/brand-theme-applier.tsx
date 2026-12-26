import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { resolveMediaUrl } from "@/lib/api";
import { setPageBrand } from "@/lib/page-title";
import { getPublicBusinessSettings } from "@/lib/spa-queries";
import {
  THEME_PREVIEW_EVENT,
  applyThemeToDocument,
  getThemePreview,
  resolveAppliedThemeId,
} from "@/lib/brand-themes";
import { isSpaKiraBrandHost } from "@/components/kira-loader";

function faviconCandidates(logoUrl?: string | null): string[] {
  const logo = resolveMediaUrl(logoUrl || "") || "";
  const out: string[] = [];
  if (logo) {
    if (logo.includes("-logo.")) {
      out.push(logo.replace("-logo.", "-favicon."));
    }
    out.push(logo);
  }
  return out;
}

function setDocumentFavicon(href: string) {
  const links = document.querySelectorAll<HTMLLinkElement>("link[rel*='icon']");
  if (!links.length) {
    const link = document.createElement("link");
    link.rel = "icon";
    link.href = href;
    document.head.appendChild(link);
    return;
  }
  links.forEach((link) => {
    link.href = href;
  });
}

/** Aplica preview o theme_id guardado a <html data-theme> + favicon/title del tenant. */
export function BrandThemeApplier() {
  const [previewTick, setPreviewTick] = useState(0);
  const router = useRouter();
  const q = useQuery({
    queryKey: ["business-settings-public"],
    queryFn: getPublicBusinessSettings,
    staleTime: 30_000,
  });

  useEffect(() => {
    const onPreview = () => setPreviewTick((n) => n + 1);
    window.addEventListener(THEME_PREVIEW_EVENT, onPreview);
    return () => window.removeEventListener(THEME_PREVIEW_EVENT, onPreview);
  }, []);

  useEffect(() => {
    const previewing = Boolean(getThemePreview());
    applyThemeToDocument(resolveAppliedThemeId(q.data?.theme_id), !previewing && Boolean(q.data?.theme_id));
  }, [q.data?.theme_id, previewTick]);

  useEffect(() => {
    // Recalcula los head() de las rutas cuando llega o cambia el nombre.
    if (q.data && setPageBrand(q.data.trade_name, q.data.descriptor)) void router.invalidate();
    const fav = faviconCandidates(q.data?.logo_url)[0];
    if (fav) setDocumentFavicon(fav);
  }, [q.data, router]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    // Preferí trade_name de API; si aún no llegó, host (*.local ≠ Kira).
    const trade = q.data?.trade_name?.trim() || "";
    const enable =
      trade === "Spa Kira" || (!trade && isSpaKiraBrandHost());
    if (enable) {
      document.documentElement.setAttribute("data-brand-cursors", "kira");
    } else {
      document.documentElement.removeAttribute("data-brand-cursors");
    }
  }, [q.data?.trade_name]);

  return null;
}
