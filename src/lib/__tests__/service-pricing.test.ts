import { describe, expect, it } from "vitest";
import {
  PENDING_SERVICE_PRICE_LABEL,
  appointmentShowsChargedPrice,
  breedChargeQuoteLabel,
  breedChargeValueLabel,
  isPendingCatalogPrice,
  servicePriceHeadline,
  servicePriceHeadlineForClient,
  servicePriceHeadlineForHome,
  servicePriceNote,
  servicePriceNoteForClient,
} from "@/lib/service-pricing";

describe("service pricing visibility", () => {
  it("shows hotel list price as base on the home card", () => {
    expect(
      servicePriceHeadlineForHome({
        price: 55000,
        price_min: 55000,
        price_max: 55000,
        category: "hotel",
      }),
    ).toBe(`${servicePriceHeadline({ price: 55000, price_min: 55000, price_max: 55000 })} base`);
    expect(
      servicePriceHeadlineForHome({
        price: 55000,
        price_min: 55000,
        price_max: 55000,
        category: "hotel",
      }),
    ).not.toMatch(/Desde/);
    expect(
      servicePriceHeadlineForHome({
        price: 80000,
        price_min: 80000,
        price_max: 80000,
        category: "spa",
      }),
    ).not.toMatch(/base/);
  });

  it("hides hotel seed notes and spa extras", () => {
    expect(
      servicePriceNote({
        price_note: "Semilla hotel · editable",
        price_min: 55000,
        price_max: 55000,
        category: "hotel",
      }),
    ).toBe("");
    expect(
      servicePriceNote({ price_note: null, price_min: 55000, price_max: 55000, category: "hotel" }),
    ).toBe("");
  });

  it("uses a veterinary note without spa extras", () => {
    expect(servicePriceNote({ price_note: null, price_min: 80000, price_max: 80000, category: "veterinary" })).toBe(
      "Valor de referencia. El monto final se confirma en recepción.",
    );
    expect(servicePriceNote({ price_note: null, price_min: 80000, price_max: 80000, category: "veterinary" })).not.toMatch(
      /tinte/,
    );
  });

  it("hides catalog amounts when pending", () => {
    const s = { price: null, price_min: null, price_max: null, price_pending: true };
    expect(isPendingCatalogPrice(s)).toBe(true);
    expect(servicePriceHeadline(s)).toBe(PENDING_SERVICE_PRICE_LABEL);
    expect(servicePriceNote(s)).toMatch(/recepción/);
  });

  it("still shows staff catalog ranges", () => {
    expect(servicePriceHeadline({ price: 50000, price_min: 50000, price_max: 80000 })).toMatch(
      /Desde/,
    );
  });

  it("shows Desde when only the minimum is set", () => {
    expect(
      servicePriceHeadline({ price: 45000, price_min: 45000, price_max: null }),
    ).toMatch(/Desde/);
    expect(
      servicePriceHeadline({ price: 45000, price_min: 45000, price_max: null }),
    ).toMatch(/45/);
  });

  it("shows breed-based desde headline for clients", () => {
    expect(
      servicePriceHeadlineForClient(
        { price: null, price_min: null, price_max: null, price_pending: true },
        { has_profile: true, breed_name: "Shih tzu", price_min: 35000, price_max: 55000 },
      ),
    ).toBe("Desde $ 35.000");
    expect(
      servicePriceNoteForClient(
        { price_pending: true, price_min: null, price_max: null, price_note: null },
        { breed_name: "Shih tzu", price_min: 35000 },
      ),
    ).toMatch(/Shih tzu/);
  });

  it("shows counter validation when pet breed has no profile", () => {
    expect(
      servicePriceHeadlineForClient(
        { price: null, price_min: null, price_max: null, price_pending: true },
        { has_profile: false, breed_name: "Otra raza" },
        true,
      ),
    ).toBe("Validar en mostrador");
  });

  it("shows staff the breed value and keeps the range off the emailed amount", () => {
    expect(breedChargeValueLabel({ price_min: 65000 })).toMatch(/65/);
    expect(breedChargeValueLabel({ price_min: 65000 })).not.toMatch(/Desde/);
    expect(breedChargeValueLabel({ price_min: 65000 })).not.toMatch(/80/);
    expect(breedChargeQuoteLabel({ price_min: 65000, price_max: 80000 })).toMatch(/65/);
    expect(breedChargeQuoteLabel({ price_min: 65000, price_max: 80000 })).toMatch(/80/);
  });

  it("hides charged price for clients until en proceso", () => {
    expect(appointmentShowsChargedPrice({ status: "pendiente" }, true)).toBe(false);
    expect(appointmentShowsChargedPrice({ status: "enproceso", price_pending: false }, true)).toBe(
      true,
    );
    expect(appointmentShowsChargedPrice({ status: "pendiente" }, false)).toBe(true);
  });
});
