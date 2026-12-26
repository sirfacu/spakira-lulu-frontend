import { ACCESS_DENIED_MESSAGE } from "@/lib/roles";

const KEY = "spakira_access_denied";

/** Una guía de ruta rebotó a la persona: el aviso se muestra una vez en la pantalla destino. */
export function rememberAccessDenied(message: string = ACCESS_DENIED_MESSAGE): void {
  try {
    if (typeof window !== "undefined") window.sessionStorage.setItem(KEY, message);
  } catch {
    /* storage bloqueado: el redirect igual protege */
  }
}

export function consumeAccessDenied(): string | null {
  try {
    if (typeof window === "undefined") return null;
    const message = window.sessionStorage.getItem(KEY);
    if (message) window.sessionStorage.removeItem(KEY);
    return message;
  } catch {
    return null;
  }
}
