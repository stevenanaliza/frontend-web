import { z } from "zod";
export const DESVIACION_RUTA = "DESVIACION_RUTA";
export const DEMORA_ASIGNACION = "DEMORA_ASIGNACION";
export const notificacionSchema = z.object({
  id: z.string().uuid(),
  tipo: z.string().min(1),
  titulo: z.string(),
  mensaje: z.string(),
  solicitud_id: z.string().uuid().nullable(),
  ruta: z.string(),
  leida: z.boolean(),
  leida_en: z.string().datetime({ offset: true }).nullable(),
  creado_en: z.string().datetime({ offset: true }),
});
export type Notificacion = z.infer<typeof notificacionSchema>;
export const conteoNotificacionesSchema = z.object({
  conteo_no_leidas: z.number().int().nonnegative(),
});
export const rutaAviso = (aviso: Notificacion) =>
  aviso.solicitud_id && aviso.ruta === `/solicitudes/${aviso.solicitud_id}`
    ? aviso.ruta
    : undefined;

// Los avisos del día no exponen el cierre del desvío. No inferir su estado activo.
export function sinAvisosDuplicados(avisos: Notificacion[]) {
  return [...new Map(avisos.map((a) => [a.id, a])).values()];
}
