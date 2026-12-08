import { api, consulta, parsear } from "./api";
import { solicitudSchema } from "./contratos-admin";
import { paginaSchema } from "./contratos";

const tamanoLote = 100;
const ordenesSchema = paginaSchema(
  solicitudSchema.pick({
    id: true,
    numero: true,
    creado_en: true,
    repartidor_asignado_id: true,
  }),
);
export const zonaHonduras = "America/Tegucigalpa";
const calendarioHonduras = new Intl.DateTimeFormat("sv-SE", {
  timeZone: zonaHonduras,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export const fechaHonduras = (valor: string | Date) =>
  calendarioHonduras.format(
    typeof valor === "string" ? new Date(valor) : valor,
  );

export async function ordenesDelDia(
  empresa: string,
  fecha: string,
  signal: AbortSignal,
) {
  const consultar = async (pagina: number) =>
    parsear(
      ordenesSchema,
      await api.solicitar(
        `/api/v1/solicitudes/${consulta({ empresa_id: empresa, pagina, tamano_pagina: tamanoLote })}`,
        { signal },
      ),
    );
  const primera = await consultar(1);
  const masReciente = primera.resultados[0];
  if (!masReciente || fechaHonduras(masReciente.creado_en) < fecha) return [];

  // La API ordena por fecha de creación descendente. En una consulta histórica,
  // busca la primera página que podría contener el día sin recorrer las más nuevas.
  const ultimaPagina = Math.ceil(primera.conteo / tamanoLote);
  const ultimaDePrimera = primera.resultados.at(-1)!;
  let inicio = 1;
  if (fechaHonduras(ultimaDePrimera.creado_en) > fecha && ultimaPagina > 1) {
    inicio = 2;
    let fin = ultimaPagina;
    while (inicio < fin) {
      const pagina = Math.floor((inicio + fin) / 2);
      const { resultados } = await consultar(pagina);
      const ultima = resultados.at(-1);
      if (ultima && fechaHonduras(ultima.creado_en) > fecha)
        inicio = pagina + 1;
      else fin = pagina;
    }
  }

  const ordenes = new Map<string, (typeof primera.resultados)[number]>();
  for (let pagina = inicio; pagina <= ultimaPagina; pagina += 1) {
    const lote = pagina === 1 ? primera : await consultar(pagina);
    for (const orden of lote.resultados) {
      const dia = fechaHonduras(orden.creado_en);
      if (dia < fecha) return [...ordenes.values()];
      if (dia === fecha) ordenes.set(orden.id, orden);
    }
    if (!lote.pagina_siguiente) break;
  }
  return [...ordenes.values()];
}
