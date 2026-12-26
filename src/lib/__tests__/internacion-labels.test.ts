import { describe, expect, it } from "vitest";
import { stayTariffLabel } from "@/lib/internacion-labels";

describe("internacion labels", () => {
  it("shows stay mode and care level in Spanish", () => {
    expect(stayTariffLabel("per_day", "any")).toBe("Por día · Cualquier nivel");
    expect(stayTariffLabel("checkinout", "observacion")).toBe("Por ingreso y salida · Observación");
  });
});
