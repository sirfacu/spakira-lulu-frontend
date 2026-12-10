/** Loader de ruta/panel. Sticker Kira solo en hosts Spa Kira; demos usan spinner neutro. */

import { cn } from "@/lib/utils";

/** Sticker de carga. Original: static/spa-kira-cursores-web/. Copia: kira-branding-assets/logos/. */
export const KIRA_LOADING_STICKER = "/spa-kira-cursores-web/kira-loading-sticker.png";

type Variant = "fullscreen" | "overlay" | "inline";

type Props = {
  variant?: Variant;
  label?: string;
  className?: string;
};

const floatStyle = {
  animation: "spakira-kira-float 1.4s ease-in-out infinite",
} as const;

/** Hosts donde la marca Spa Kira (sticker/cursors) es correcta. */
export function isSpaKiraBrandHost(hostname?: string): boolean {
  const h = (hostname ?? (typeof window !== "undefined" ? window.location.hostname : "")).toLowerCase();
  if (!h) return false;
  return (
    h === "dev.spakira.co" ||
    h === "spakira.e-mac.co" ||
    h === "localhost" ||
    h === "127.0.0.1" ||
    h.endsWith(".spakira.co")
  );
}

export function KiraLoader({
  variant = "inline",
  label = "cargando tu experiencia",
  className,
}: Props) {
  const useKiraSticker = isSpaKiraBrandHost();

  const mark = useKiraSticker ? (
    <img
      src={KIRA_LOADING_STICKER}
      alt=""
      className={
        variant === "inline"
          ? "h-20 w-20 select-none object-contain drop-shadow-sm"
          : "h-28 w-28 select-none object-contain drop-shadow-sm sm:h-32 sm:w-32"
      }
      style={floatStyle}
      draggable={false}
    />
  ) : (
    <div
      className={
        variant === "inline"
          ? "h-12 w-12 rounded-full border-4 border-border border-t-primary"
          : "h-14 w-14 rounded-full border-4 border-border border-t-primary sm:h-16 sm:w-16"
      }
      style={{ animation: "spakira-kira-spin 0.9s linear infinite" }}
      aria-hidden
    />
  );

  const content = (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-4 px-6",
        variant === "inline" && "py-10",
        className,
      )}
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      {mark}
      <p
        className={
          variant === "inline"
            ? cn("text-center text-xl text-accent", useKiraSticker && "font-script")
            : cn(
                "text-center text-2xl text-accent sm:text-3xl",
                useKiraSticker && "font-script",
              )
        }
      >
        {label}
      </p>
    </div>
  );

  if (variant === "fullscreen") {
    return (
      <div className="fixed inset-0 z-50 grid place-items-center bg-background">
        {content}
        <KiraLoaderKeyframes />
      </div>
    );
  }

  if (variant === "overlay") {
    return (
      <div className="pointer-events-none fixed inset-0 z-40 grid place-items-center bg-background/90 backdrop-blur-sm">
        {content}
        <KiraLoaderKeyframes />
      </div>
    );
  }

  return (
    <>
      {content}
      <KiraLoaderKeyframes />
    </>
  );
}

function KiraLoaderKeyframes() {
  return (
    <style>
      {
        "@keyframes spakira-kira-float { 0%, 100% { transform: translateY(0) scale(1); } 50% { transform: translateY(-8px) scale(1.04); } }" +
        "@keyframes spakira-kira-spin { to { transform: rotate(360deg); } }"
      }
    </style>
  );
}
