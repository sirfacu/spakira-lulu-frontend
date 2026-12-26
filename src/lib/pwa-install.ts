/** Instalación de la app en el celular. Sin service worker: no se guarda ninguna copia de datos. */

export type InstallOption = "none" | "prompt" | "ios" | "android";

export type InstallEnv = {
  userAgent: string;
  maxTouchPoints: number;
  standalone: boolean;
  hasPrompt: boolean;
};

/** Qué ofrecer: nada en computador o ya instalada; el aviso del navegador si existe; si no, los pasos. */
export function installOption(env: InstallEnv): InstallOption {
  if (env.standalone) return "none";
  // El iPad se presenta como Macintosh; se distingue porque es táctil.
  const ios =
    /iPhone|iPad|iPod/.test(env.userAgent) ||
    (/Macintosh/.test(env.userAgent) && env.maxTouchPoints > 1);
  if (ios) return "ios";
  if (!/Android/.test(env.userAgent)) return "none";
  return env.hasPrompt ? "prompt" : "android";
}

/** Evento de Chrome que permite abrir la instalación desde un botón propio. */
type BeforeInstallPromptEvent = Event & { prompt: () => Promise<unknown> };

let deferred: BeforeInstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();

function notify() {
  for (const fn of listeners) fn();
}

/** Se llama al montar la app: el evento puede llegar antes de que exista el menú. */
export function listenForInstall(): () => void {
  const onPrompt = (e: Event) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    notify();
  };
  const onInstalled = () => {
    deferred = null;
    installed = true;
    notify();
  };
  window.addEventListener("beforeinstallprompt", onPrompt);
  window.addEventListener("appinstalled", onInstalled);
  return () => {
    window.removeEventListener("beforeinstallprompt", onPrompt);
    window.removeEventListener("appinstalled", onInstalled);
  };
}

export function subscribeInstall(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function currentInstallOption(): InstallOption {
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return installOption({
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints,
    standalone:
      installed || iosStandalone || window.matchMedia("(display-mode: standalone)").matches,
    hasPrompt: deferred !== null,
  });
}

/** Abre la instalación del navegador. El evento sirve una sola vez. */
export async function promptInstall(): Promise<void> {
  const event = deferred;
  deferred = null;
  try {
    await event?.prompt();
  } finally {
    notify();
  }
}
