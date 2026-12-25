const MODE_LABEL: Record<string, string> = {
  per_day: "Por día",
  checkinout: "Por ingreso y salida",
  hourly_range: "Por rango horario",
};

const CARE_LABEL: Record<string, string> = {
  any: "Cualquier nivel",
  observacion: "Observación",
  delicado: "Delicado",
  intensivos: "Intensivos",
};

export function stayModeLabel(mode: string | null | undefined): string {
  if (!mode) return "";
  return MODE_LABEL[mode] ?? mode;
}

export function careLevelLabel(level: string | null | undefined): string {
  if (!level) return "";
  return CARE_LABEL[level] ?? level;
}

export function stayTariffLabel(mode: string | null | undefined, careLevel: string | null | undefined): string {
  return `${stayModeLabel(mode)} · ${careLevelLabel(careLevel)}`;
}
