import { afterEach, describe, expect, it, vi } from "vitest";

import { openSaleEvidence, uploadSaleEvidence } from "../api";

describe("comprobante de venta sin cita", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sube al almacenamiento privado, no a la carpeta de fotos", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ key: "tenants/t/payment_evidence/a.jpg" }),
    });
    vi.stubGlobal("fetch", fetchMock);
    const out = await uploadSaleEvidence(new File(["x"], "a.jpg", { type: "image/jpeg" }));
    expect(out.key).toBe("tenants/t/payment_evidence/a.jpg");
    expect(fetchMock.mock.calls[0]?.[0]).toMatch(/\/sales\/payment-evidence$/);
  });

  it("abre directo las URL antiguas", async () => {
    const open = vi.fn();
    const fetchMock = vi.fn();
    vi.stubGlobal("window", { ...globalThis.window, open });
    vi.stubGlobal("fetch", fetchMock);
    await openSaleEvidence("s1", "https://cdn.example.test/pets/a.jpg");
    expect(open).toHaveBeenCalledWith(
      "https://cdn.example.test/pets/a.jpg",
      "_blank",
      "noopener,noreferrer",
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("pide las claves privadas (y esquemas raros) al endpoint autenticado", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 404 });
    vi.stubGlobal("fetch", fetchMock);
    for (const stored of ["tenants/t/payment_evidence/a.jpg", "javascript:alert(1)"]) {
      await expect(openSaleEvidence("s1", stored)).rejects.toThrow("No se pudo abrir");
    }
    expect(fetchMock.mock.calls[0]?.[0]).toMatch(/\/sales\/s1\/payment-evidence$/);
  });
});
