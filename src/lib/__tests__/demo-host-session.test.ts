import { afterEach, describe, expect, it, vi } from "vitest";

describe("sesión en host de demo", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("un host NOMBRE.e-mac.co usa cookie, no el JWT de localStorage", async () => {
    vi.stubGlobal("localStorage", {
      getItem: () => "no-usar",
      setItem: () => {},
      removeItem: () => {},
    });
    vi.stubGlobal("window", {
      location: { hostname: "patitas.e-mac.co", protocol: "http:", port: "" },
      localStorage: globalThis.localStorage,
    });
    const { usesHttpOnlySession, getToken } = await import("../api");
    expect(usesHttpOnlySession()).toBe(true);
    expect(getToken()).toBe(null);
  });
});
