import { z } from "zod";
import { api, consulta, ContratoError, parsear } from "./api";
import { resumenSchema } from "./contratos";

const serieEntregasSchema = z.object({
  empresa_id: z.string().nullable(),
  fecha_desde: z.iso.date(),
  fecha_hasta: z.iso.date(),
  motoristas: z.array(
    z.object({
      repartidor: resumenSchema.shape.repartidor.pick({
        id: true,
        nombres: true,
        apellidos: true,
      }),
      total_periodo: z.number().int().positive(),
      entregas_por_dia: z.array(
        z.object({
          fecha_operativa: z.iso.date(),
          entregadas: z.number().int().positive(),
        }),
      ),
    }),
  ),
});

export const milisegundosPorDia = 86_400_000;
export type SerieMotorista = {
  id: string;
  nombre: string;
  entregas: number;
  actividad: { dia: number; acumuladas: number }[];
};

export async function viajesPorMotorista(
  desde: string,
  hasta: string,
  empresaId: string,
  signal: AbortSignal,
) {
  const ruta = `/api/v1/reportes/motoristas/entregas/${consulta({
    fecha_desde: desde,
    fecha_hasta: hasta,
    empresa_id: empresaId,
  })}`;
  const serie = parsear(
    serieEntregasSchema,
    await api.solicitar(ruta, { signal }),
  );
  if (serie.empresa_id !== (empresaId || null))
    throw new ContratoError(["empresa_id"]);
  if (serie.fecha_desde !== desde || serie.fecha_hasta !== hasta)
    throw new ContratoError(["fecha_desde", "fecha_hasta"]);
  const inicio = Date.parse(desde);
  const motoristas = new Set<string>();

  return serie.motoristas
    .map(({ repartidor, total_periodo, entregas_por_dia }): SerieMotorista => {
      if (motoristas.has(repartidor.id))
        throw new ContratoError(["repartidor.id"]);
      motoristas.add(repartidor.id);

      let acumuladas = 0;
      let ultimoDia = "";
      const actividad = entregas_por_dia
        .sort((a, b) => a.fecha_operativa.localeCompare(b.fecha_operativa))
        .map(({ fecha_operativa, entregadas }) => {
          if (
            fecha_operativa < desde ||
            fecha_operativa > hasta ||
            fecha_operativa === ultimoDia
          )
            throw new ContratoError(["entregas_por_dia.fecha_operativa"]);
          ultimoDia = fecha_operativa;
          acumuladas += entregadas;
          return {
            dia: (Date.parse(fecha_operativa) - inicio) / milisegundosPorDia,
            acumuladas,
          };
        });
      if (acumuladas !== total_periodo)
        throw new ContratoError(["total_periodo"]);
      return {
        id: repartidor.id,
        nombre: `${repartidor.nombres} ${repartidor.apellidos}`.trim(),
        entregas: total_periodo,
        actividad,
      };
    })
    .sort(
      (a, b) =>
        b.entregas - a.entregas || a.nombre.localeCompare(b.nombre, "es"),
    );
}
