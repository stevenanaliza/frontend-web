import { z } from "zod";
import { cantidadSchema, ordenesSchema } from "./carga";
import { camposCobertura } from "./cobertura";
import { perfilSchema, resumenSchema } from "./contratos";

const contador = z.number().int().nonnegative();
const decimal = z.string().nullable();
const nombreId = z.object({ id: z.string(), nombre: z.string() });
const persona = z.object({
  id: z.string(),
  nombres: z.string(),
  apellidos: z.string(),
});
const ubicacion = nombreId.extend({
  direccion: z.string(),
  latitud: decimal,
  longitud: decimal,
});
export const empresaSchema = nombreId.extend({ estado: z.string() });
export const rolAsignableSchema = z.object({
  codigo: z.string(),
  nombre: z.string(),
  descripcion: z.string(),
  permite_alcance_global: z.boolean(),
  permite_alcance_empresa: z.boolean(),
  permite_alcance_sucursal: z.boolean(),
});
export const rolesAsignablesSchema = z.object({
  resultados: z.array(rolAsignableSchema),
});
export const ubicacionEmpresaSchema = z.object({
  id: z.string(),
  empresa_id: z.string(),
  estado: z.string(),
  permite_origen: z.boolean(),
  permite_destino: z.boolean(),
  ubicacion: ubicacion.extend({ estado: z.string() }),
});
export const sucursalSchema = nombreId.extend({
  empresa_id: z.string(),
  codigo: z.string().nullable(),
  telefono: z.string().nullable(),
  correo: z.string().nullable(),
  estado: z.string(),
  ubicacion: ubicacion,
});
export const usuarioSchema = persona.extend({
  correo: z.string(),
  telefono: z.string().nullable(),
  empresa_id: z.string().nullable(),
  sucursal_id: z.string().nullable(),
  estado: z.string(),
  roles: perfilSchema.shape.roles,
  creado_en: z.string(),
});
export const cuentaMotoristaElegibleSchema = usuarioSchema.pick({
  id: true,
  nombres: true,
  apellidos: true,
  correo: true,
  telefono: true,
  estado: true,
  empresa_id: true,
  sucursal_id: true,
});
export const rolesHistorialSchema = z.object({
  resultados: z.array(
    z.object({
      id: z.string(),
      rol: z.object({
        codigo: z.string(),
        nombre: z.string(),
        descripcion: z.string(),
      }),
      tipo_alcance: z.string(),
      empresa_id: z.string().nullable(),
      sucursal_id: z.string().nullable(),
      activo: z.boolean(),
      asignado_por_id: z.string().nullable(),
      asignado_en: z.string(),
      revocado_por_id: z.string().nullable(),
      revocado_en: z.string().nullable(),
    }),
  ),
});
const proximaParadaSchema = z.object({
  solicitud_id: z.string(),
  numero_solicitud: z.string(),
  tipo: z.enum(["RECOLECCION", "ENTREGA"]),
  estado_solicitud: z.string(),
  ubicacion_nombre: z.string().nullable(),
  destino_especial: z.string().nullable(),
  version_ruta: z.number().int().nullable(),
  criterio: z.object({
    codigo: z.string(),
    mensaje: z.string(),
    distancia_metros: z.number().nonnegative().nullable(),
  }),
});
export type DatosProximaParada = z.infer<typeof proximaParadaSchema>;

export const motoristaSchema = resumenSchema.shape.carga_actual.extend({
  ...camposCobertura,
  id: z.string(),
  usuario: persona.extend({
    correo: z.string(),
    telefono: z.string().nullable(),
    estado: z.string(),
  }),
  empresa_id: z.string().nullable(),
  vehiculo: z
    .object({
      id: z.string(),
      placa: z.string().nullable(),
      tipo: z.string(),
      estado: z.string(),
      marca: z.string().nullable().optional(),
      modelo: z.string().nullable().optional(),
      anio: z.number().int().nullable().optional(),
      notas: z.string().nullable().optional(),
    })
    .nullable(),
  activo: z.boolean(),
  // Ausentes en despliegues anteriores a 0.42.0; no equivalen a false/null.
  en_almuerzo: z.boolean().optional(),
  almuerzo_iniciado_en: z
    .string()
    .datetime({ offset: true })
    .nullable()
    .optional(),
  proxima_parada: proximaParadaSchema.nullish(),
});
export type Motorista = z.infer<typeof motoristaSchema>;
export const grupoSucursalSchema = z.object({
  empresa_id: z.string(),
  empresa_nombre: z.string(),
  sucursal_id: z.string().nullable(),
  sucursal_nombre: z.string().nullable(),
  total: contador,
});
export const grupoSolicitanteSchema = z.object({
  empresa_id: z.string(),
  empresa_nombre: z.string(),
  solicitada_por_id: z.string(),
  solicitante_nombres: z.string(),
  solicitante_apellidos: z.string(),
  total: contador,
});
export type GrupoSolicitud =
  z.infer<typeof grupoSucursalSchema> | z.infer<typeof grupoSolicitanteSchema>;
export const solicitudSchema = z.object({
  id: z.string(),
  numero: z.string(),
  empresa_id: z.string(),
  sucursal_id: z.string().nullable(),
  sucursal: nombreId.nullable(),
  solicitada_por_id: z.string(),
  solicitante: persona,
  repartidor_asignado_id: z.string().nullable(),
  prioridad: z.string(),
  modalidad: z.string(),
  estado: z.string(),
  cantidad_ordenes: ordenesSchema.nullish(),
  cantidad_tubos: cantidadSchema.nullable(),
  cantidad_frascos: cantidadSchema.nullable().optional(),
  tipo_servicio: nombreId.extend({ codigo: z.string() }),
  origen: ubicacion,
  destino: ubicacion.nullable(),
  destino_especial: z.string().nullable(),
  creado_en: z.string(),
});
export const pendienteAsignacionSchema = solicitudSchema
  .pick({
    id: true,
    numero: true,
    empresa_id: true,
    sucursal: true,
    estado: true,
    prioridad: true,
  })
  .extend({
    origen_nombre: z.string(),
    reasignacion_pendiente: z.boolean(),
    pendiente_desde: z.string().datetime({ offset: true }),
    minutos_en_espera: contador,
    en_demora: z.boolean(),
    motivo_alerta: z
      .object({ codigo: z.string(), mensaje: z.string() })
      .nullable(),
  });
const cantidadAnteriorEvento = cantidadSchema
  .nullable()
  .optional()
  .catch(undefined);
const cantidadNuevaEvento = cantidadSchema.optional().catch(undefined);
const metadatosCargaSchema = z.object({
  cantidad_ordenes_anterior: ordenesSchema.nullish().catch(undefined),
  cantidad_ordenes_nueva: ordenesSchema.nullish().catch(undefined),
  cantidad_tubos_anterior: cantidadAnteriorEvento,
  cantidad_tubos_nueva: cantidadNuevaEvento,
  cantidad_frascos_anterior: cantidadAnteriorEvento,
  cantidad_frascos_nueva: cantidadNuevaEvento,
  motivo: z.string().optional().catch(undefined),
});

const detalleActualSchema = solicitudSchema.extend({
  puede_editar_carga: z.boolean().optional(),
  diagnostico_asignacion: z
    .object({
      codigo: z.string(),
      mensaje: z.string(),
      modo: z.enum(["AUTOMATICA", "MANUAL"]),
      consultado_en: z.string().datetime({ offset: true }),
      motoristas_elegibles: contador,
      motivos: z.array(
        z.object({
          codigo: z.string(),
          mensaje: z.string(),
          motoristas: contador,
        }),
      ),
    })
    .nullish(),
  notas: z.string().nullable(),
  articulos_historicos: z.array(
    z.object({
      id: z.string(),
      tipo_articulo: z.string(),
      descripcion: z.string().nullable(),
      cantidad: z.string(),
      codigo_referencia: z.string().nullable(),
      condicion_transporte: z.string().nullable(),
      notas: z.string().nullable(),
    }),
  ),
  eventos: z.array(
    z.object({
      id: z.string(),
      tipo: z.string(),
      realizado_por_id: z.string().nullable(),
      repartidor_id: z.string().nullable(),
      creado_en: z.string(),
      metadatos: metadatosCargaSchema.optional().catch(undefined),
    }),
  ),
  asignada_en: z.string().nullable(),
  recolectada_en: z.string().nullable(),
  entregada_en: z.string().nullable(),
});
// Lectura compatible con el despliegue previo; ningún artículo vuelve al POST.
export const detalleSolicitudSchema = z.preprocess((valor) => {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) return valor;
  const datos = valor as Record<string, unknown>;
  return datos.articulos_historicos === undefined &&
    datos.articulos !== undefined
    ? { ...datos, articulos_historicos: datos.articulos }
    : datos;
}, detalleActualSchema);
export const evidenciaSchema = z.object({
  id: z.string(),
  solicitud_id: z.string(),
  repartidor_id: z.string().nullable(),
  tipo: z.string(),
  tipo_contenido: z.string(),
  tamano_bytes: contador,
  latitud: decimal,
  longitud: decimal,
  capturada_en: z.string(),
  notas: z.string().nullable(),
  archivo_disponible: z.boolean(),
  // Opcionales mientras el backend 0.46 termina de publicarse en Render.
  imagen_expira_en: z.string().datetime({ offset: true }).nullable().optional(),
  imagen_eliminada_en: z
    .string()
    .datetime({ offset: true })
    .nullable()
    .optional(),
  temperatura_contenedor_c: decimal,
  fuente_temperatura: z.string().nullable(),
});
export type Evidencia = z.infer<typeof evidenciaSchema>;
export const modalidadesSolicitud: Record<string, string> = {
  ABIERTO: "Abierto",
  ENTRE_SUCURSALES: "Entre sucursales",
  CLINICA_REFERENCIA: "Clínicas de referencia",
  EMPRESA_TRANSPORTE: "Empresa de transporte",
  ESPECIAL: "Envío especial",
};

export const estadosSolicitud: Record<string, string> = {
  PENDING: "Pendiente",
  ASSIGNED: "Asignada",
  GOING_TO_PICKUP: "Hacia recolección",
  AT_PICKUP: "En recolección",
  PICKED_UP: "Recogida",
  IN_TRANSIT: "En tránsito",
  AT_DESTINATION: "En destino",
  DELIVERED: "Entregada",
  PICKUP_FAILED: "Recolección fallida",
  DELIVERY_FAILED: "Entrega fallida",
  CANCELLED: "Cancelada",
};
