import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { installOption } from "../pwa-install";

const ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/140.0 Mobile Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Safari/604.1";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.0 Safari/605.1.15";
const base = { userAgent: ANDROID, maxTouchPoints: 5, standalone: false, hasPrompt: false };

describe("installOption", () => {
  it("usa el aviso del navegador en Android y, si falta, muestra los pasos", () => {
    expect(installOption({ ...base, hasPrompt: true })).toBe("prompt");
    expect(installOption(base)).toBe("android");
  });

  it("muestra los pasos en iPhone y iPad", () => {
    expect(installOption({ ...base, userAgent: IPHONE })).toBe("ios");
    expect(installOption({ ...base, userAgent: MAC })).toBe("ios");
  });

  it("no aparece en computador ni con la app instalada", () => {
    expect(installOption({ ...base, userAgent: MAC, maxTouchPoints: 0, hasPrompt: true })).toBe(
      "none",
    );
    expect(installOption({ ...base, standalone: true, hasPrompt: true })).toBe("none");
  });
});

describe("manifest.webmanifest", () => {
  const root = path.resolve(process.cwd(), "static");
  const manifest = JSON.parse(readFileSync(path.join(root, "manifest.webmanifest"), "utf8")) as {
    start_url: string;
    display: string;
    icons: { src: string; sizes: string; purpose: string }[];
  };

  it("abre en el panel como app", () => {
    expect(manifest.start_url).toBe("/panel");
    expect(manifest.display).toBe("standalone");
  });

  it("declara íconos que existen y miden lo que dicen", () => {
    for (const icon of manifest.icons) {
      const file = path.join(root, icon.src);
      expect(existsSync(file), icon.src).toBe(true);
      const png = readFileSync(file);
      expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(icon.sizes);
    }
    const kinds = manifest.icons.map((i) => `${i.sizes} ${i.purpose}`);
    expect(kinds).toEqual(
      expect.arrayContaining(["192x192 any", "512x512 any", "512x512 maskable"]),
    );
  });
});

describe("caché", () => {
  it("la app no registra un service worker", () => {
    const sources = ["src/lib/pwa-install.ts", "src/routes/__root.tsx"];
    for (const file of sources) {
      expect(readFileSync(path.resolve(process.cwd(), file), "utf8")).not.toMatch(
        /serviceWorker\.register/,
      );
    }
  });
});
