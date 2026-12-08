import { z } from "zod";
import type { Perfil } from "./contratos";
import { puedeElegirEmpresa, puedeElegirEmpresaMotoristas } from "./permisos";
export const camposCobertura = {
  pais_operacion_id: z.string().uuid().nullable().optional(),
  departamento_operacion: z.string().max(150).optional(),
  cobertura_configurada: z.boolean().optional(),
};
export type Cobertura = {
  pais_operacion_id?: string | null;
  departamento_operacion?: string;
  cobertura_configurada?: boolean;
};
export const departamentosSchema = z.object({
  departamentos: z.array(
    z.object({
      pais_operacion_id: z.string().uuid(),
      pais_nombre: z.string().min(1),
      departamento_operacion: z.string().trim().min(1).max(150),
    }),
  ),
});
const departamento = z.string().trim().min(1).max(150);
export function entradaCobertura(red: boolean, pais: string, nombre: string) {
  return (
    red
      ? z.object({
          pais_operacion_id: z.string().uuid(),
          departamento_operacion: departamento,
        })
      : z.object({ departamento_operacion: departamento })
  ).safeParse({
    ...(red ? { pais_operacion_id: pais.trim() } : {}),
    departamento_operacion: nombre,
  });
}
export const puedeAdministrarCobertura = (
  perfil: Perfil | null,
  empresa?: string | null,
) => {
  if (!perfil?.permisos.includes("repartidor.administrar")) return false;
  if (puedeElegirEmpresa(perfil))
    return (
      empresa == null && perfil.roles.some((r) => r.tipo_alcance === "GLOBAL")
    );
  if (empresa && puedeElegirEmpresaMotoristas(perfil)) return true;
  return (
    Boolean(perfil.empresa?.id) &&
    (empresa === undefined || empresa === perfil.empresa?.id) &&
    perfil.roles.some(
      (r) =>
        r.tipo_alcance === "GLOBAL" ||
        (r.tipo_alcance === "EMPRESA" && r.empresa_id === perfil.empresa?.id),
    )
  );
};
export const textoCobertura = (m: Cobertura) =>
  m.cobertura_configurada === undefined
    ? "Sin información de cobertura"
    : m.cobertura_configurada
      ? m.departamento_operacion || "Departamento no informado"
      : "Departamento pendiente";
