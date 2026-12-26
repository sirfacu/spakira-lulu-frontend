import { afterEach, describe, expect, it, vi } from "vitest";

describe("getApiBase host horneado", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("usa el mismo host si la URL horneada es de otro nombre", async () => {
    vi.stubEnv("VITE_API_URL", "http://patitas.e-mac.co/api");
    vi.stubGlobal("window", {
      location: {
        hostname: "demo-xxxx.trycloudflare.com",
        protocol: "https:",
        port: "",
      },
    });
    const { getApiBase } = await import("../api");
    expect(getApiBase()).toBe("https://demo-xxxx.trycloudflare.com/api");
  });

  it("conserva la URL horneada cuando el host coincide", async () => {
    vi.stubEnv("VITE_API_URL", "http://patitas.e-mac.co/api");
    vi.stubGlobal("window", {
      location: { hostname: "patitas.e-mac.co", protocol: "http:", port: "" },
    });
    const { getApiBase } = await import("../api");
    expect(getApiBase()).toBe("http://patitas.e-mac.co/api");
  });
});
