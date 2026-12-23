import { describe, expect, it } from "vitest";
import { homeTitle, pageTitle, setPageBrand } from "../page-title";

describe("page-title", () => {
  it("usa el nombre configurado y no uno fijo", () => {
    setPageBrand("", "");
    expect(pageTitle("Agenda")).toBe("Agenda");
    expect(homeTitle()).toBe("Inicio");

    expect(setPageBrand(" Otro Spa ", "Baño canino")).toBe(true);
    expect(pageTitle("Agenda")).toBe("Agenda | Otro Spa");
    expect(homeTitle()).toBe("Otro Spa — Baño canino");
    expect(setPageBrand("Otro Spa", "Baño canino")).toBe(false);
  });
});
