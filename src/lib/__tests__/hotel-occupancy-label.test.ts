import { describe, expect, it } from "vitest";
import {
  hotelCellMetaLine,
  hotelCellOwnerLine,
  hotelCellPetLine,
} from "../hotel-occupancy-label";

describe("hotel occupancy labels", () => {
  it("shows Libre for empty cell", () => {
    expect(hotelCellPetLine(undefined)).toBe("Libre");
    expect(hotelCellOwnerLine(undefined)).toBe("");
  });

  it("shows pet and owner for disambiguation", () => {
    const cell = {
      kind: "overnight",
      pet_name: "Hachiko",
      owner_name: "Ana Pérez",
    };
    expect(hotelCellPetLine(cell)).toBe("Hachiko");
    expect(hotelCellOwnerLine(cell)).toBe("Ana Pérez");
    expect(hotelCellMetaLine(cell)).toBe("Ana Pérez · noche");
  });

  it("labels colegio without owner still shows product", () => {
    expect(
      hotelCellMetaLine({ kind: "daycare", pet_name: "Luna", owner_name: null }),
    ).toBe("colegio");
  });
});
