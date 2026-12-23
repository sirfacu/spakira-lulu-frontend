import { ApiError } from "@/lib/api";
import { ACCESS_DENIED_MESSAGE } from "@/lib/roles";

/** Solo 403/404 se presentan como enlace que no abre; el resto es un fallo de carga. */
export function loadErrorMessage(error: unknown): string {
  if (error instanceof ApiError && (error.status === 403 || error.status === 404)) {
    return ACCESS_DENIED_MESSAGE;
  }
  return "No pudimos cargar la información. Intenta de nuevo.";
}
