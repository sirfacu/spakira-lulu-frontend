function day(iso: string): string {
  return new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("es-CO", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

/** Un día, o "del … al …" si el pedido dura más. */
export function requestDates(startsOn: string, endsOn: string): string {
  return startsOn.slice(0, 10) === endsOn.slice(0, 10)
    ? day(startsOn)
    : `del ${day(startsOn)} al ${day(endsOn)}`;
}

/** Qué le decimos al dueño de cada pedido. Un pedido sin confirmar nunca promete el lugar. */
export function clientRequestStatus(item: { kind: string; confirmed?: boolean }): string {
  if (item.kind === "hotel_plan") return "Pendiente de pago en recepción";
  return item.confirmed ? "Confirmada" : "Esperando confirmación";
}
