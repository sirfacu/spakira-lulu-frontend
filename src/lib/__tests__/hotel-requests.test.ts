import { describe, expect, it } from "vitest";
import { clientRequestStatus, requestDates } from "../hotel-requests";
import { hotelStatusLabel } from "../owner-timeline";

describe("hotel requests", () => {
  it("shows one day or the whole range", () => {
    expect(requestDates("2027-01-04", "2027-01-04")).not.toContain(" al ");
    expect(requestDates("2027-01-04", "2027-01-06")).toMatch(/^del .*4.* al .*6/);
  });

  it("never tells the client a request is confirmed before reception does it", () => {
    expect(clientRequestStatus({ kind: "hotel_night" })).toBe("Esperando confirmación");
    expect(clientRequestStatus({ kind: "colegio_day", confirmed: false })).toBe(
      "Esperando confirmación",
    );
    expect(clientRequestStatus({ kind: "hotel_night", confirmed: true })).toBe("Confirmada");
    expect(clientRequestStatus({ kind: "hotel_plan" })).toBe("Pendiente de pago en recepción");
    expect(hotelStatusLabel("pending")).toBe("Esperando confirmación");
  });
});
