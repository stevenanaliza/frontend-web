export type FormatoReporte = "xlsx" | "pdf";
export type TipoReporte = "motoristas" | "servicios";
export type DescargaReporte = { blob: Blob; nombre: string };
export const tiposReporte: Record<FormatoReporte, string> = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pdf: "application/pdf",
};

export function nombreReporte(
  disposition: string | null,
  formato: FormatoReporte,
  nombreBase = "vitago-motoristas",
) {
  let nombre = "";
  const extendido = disposition?.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
  if (extendido) {
    try {
      nombre = decodeURIComponent(extendido[1].trim());
    } catch {
      /* Usar filename normal. */
    }
  }
  if (!nombre) {
    const normal = disposition?.match(
      /(?:^|;)\s*filename\s*=\s*(?:"([^"]*)"|([^;]*))/i,
    );
    nombre = (normal?.[1] ?? normal?.[2] ?? "").trim();
  }
  nombre =
    nombre
      .split(/[\\/]/)
      .at(-1)
      ?.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "")
      .trim() ?? "";
  if (
    !nombre ||
    nombre.length > 180 ||
    !nombre.toLowerCase().endsWith(`.${formato}`)
  )
    return `${nombreBase}.${formato}`;
  return nombre;
}
