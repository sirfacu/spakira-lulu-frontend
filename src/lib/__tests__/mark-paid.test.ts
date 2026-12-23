import { describe, expect, it, vi } from "vitest";

const api = vi.fn().mockResolvedValue({ ok: true });
vi.mock("@/lib/api", async (orig) => ({ ...(await orig<typeof import("@/lib/api")>()), api }));

describe("registrar cobro: contrato de la API", () => {
  it("envía medio y total como objeto; api() ya lo serializa (dos veces daba 422)", async () => {
    const { markAppointmentPaid, getPaymentPreview } = await import("../spa-queries");
    const body = { payment_method: "efectivo", expected_total: 50000 };
    await markAppointmentPaid("abc", body);
    expect(api).toHaveBeenCalledWith("/appointments/abc/mark-paid", { method: "POST", body });
    await getPaymentPreview("abc");
    expect(api).toHaveBeenCalledWith("/appointments/abc/payment-preview");
  });
});
