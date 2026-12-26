import { describe, expect, it } from "vitest";
import { saleOriginLabel, salePaymentMeta } from "../format";
import { canRegisterSalePayment } from "../register-payment";

describe("sales history", () => {
  it("names each concept charged at the counter with its module", () => {
    const concept = "Servicio · Deslanado";
    expect(saleOriginLabel({ source: "mostrador", concept, pet_name: "Rocky" })).toBe(
      "Spa · Deslanado · Rocky",
    );
    expect(saleOriginLabel({ source: "veterinary", concept: "Consulta" })).toBe(
      "Veterinaria · Consulta",
    );
    expect(saleOriginLabel({ source: "hotel", concept: "Plan 2 d/sem" })).toBe(
      "Hotel · Plan 2 d/sem",
    );
  });

  it("keeps the labels of the other sales", () => {
    expect(saleOriginLabel({ source: "cita", pet_name: "Rocky" })).toBe("Spa · Servicio · Rocky");
    expect(saleOriginLabel({ source: "hotel" })).toBe("Hotel");
    expect(saleOriginLabel({ source: "mostrador" })).toBe("Spa · Mostrador");
  });

  it("does not offer to charge an appointment that waits for confirmation", () => {
    const sale = {
      source: "cita",
      status: "activa",
      appointment_id: "a",
      payment_status: "pendiente",
      payment_method: "nequi",
    };
    expect(canRegisterSalePayment(sale)).toBe(true);
    const waiting = { ...sale, ticket_status: "pendiente_validacion" };
    expect(canRegisterSalePayment(waiting)).toBe(false);
    expect(salePaymentMeta(waiting).label).toBe("Por validar");
  });
});
