import { describe, expect, it } from "vitest";
import { clampCrop, cropRect, initialCrop, panCrop, zoomCrop } from "../photo-crop";

const wide = { width: 4000, height: 3000 };

describe("recuadro de la foto", () => {
  it("arranca centrado y con el lado menor completo", () => {
    expect(cropRect(wide, initialCrop(wide))).toEqual({ x: 500, y: 0, side: 3000 });
  });
  it("arrastrar la foto a la derecha muestra lo que estaba a la izquierda", () => {
    const c = panCrop(wide, initialCrop(wide), 50, 0, 300);
    expect(cropRect(wide, c)).toEqual({ x: 0, y: 0, side: 3000 });
  });
  it("nunca deja huecos: el recuadro no sale de la foto", () => {
    const c = panCrop(wide, zoomCrop(wide, initialCrop(wide), 2), -9999, -9999, 300);
    expect(cropRect(wide, c)).toEqual({ x: 2500, y: 1500, side: 1500 });
    // Al alejar desde una esquina vuelve a entrar en la foto.
    expect(cropRect(wide, zoomCrop(wide, c, 1))).toEqual({ x: 1000, y: 0, side: 3000 });
  });
  it("limita el acercamiento", () => {
    expect(zoomCrop(wide, initialCrop(wide), 99).zoom).toBe(4);
    expect(clampCrop(wide, { cx: 0, cy: 0, zoom: 0.1 }).zoom).toBe(1);
  });
});
