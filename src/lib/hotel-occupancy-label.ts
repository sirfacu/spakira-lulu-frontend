/** Etiquetas de celda ocupación hotel (mascota + dueño). */

export type HotelOccupancyCellLike = {
  kind: string;
  pet_name?: string | null;
  owner_name?: string | null;
  reason?: string | null;
};

export function hotelCellPetLine(cell: HotelOccupancyCellLike | undefined): string {
  if (!cell) return "Libre";
  if (cell.kind === "block") return "Bloqueo";
  return (cell.pet_name || "").trim() || (cell.kind === "daycare" ? "Colegio" : "Noche");
}

export function hotelCellOwnerLine(cell: HotelOccupancyCellLike | undefined): string {
  if (!cell || cell.kind === "block") return "";
  return (cell.owner_name || "").trim();
}

/** Línea secundaria: dueño · producto (pack/noche/colegio). */
export function hotelCellMetaLine(cell: HotelOccupancyCellLike | undefined): string {
  if (!cell || cell.kind === "block") return "";
  const owner = hotelCellOwnerLine(cell);
  const product =
    cell.kind === "daycare" ? "colegio" : cell.kind === "overnight" ? "noche" : cell.kind;
  if (owner) return `${owner} · ${product}`;
  return product;
}
