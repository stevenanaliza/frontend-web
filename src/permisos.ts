import type { z } from "zod";
import type { Perfil } from "./contratos";
import type { usuarioSchema } from "./contratos-admin";
export const permisosReporte = [
  "repartidor.ver",
  "reporte.ver",
  "solicitud.ver",
  "jornada.ver",
  "evidencia.ver",
];
export const tieneTodos = (perfil: Perfil, permisos: string[]) =>
  permisos.every((p) => perfil.permisos.includes(p));
export const puedeCrearCuenta = (perfil: Perfil | null) =>
  Boolean(perfil && tieneTodos(perfil, ["usuario.administrar", "rol.asignar"]));
const esSuperadministrador = (perfil: Perfil | null) =>
  perfil?.roles.some(
    (rol) =>
      rol.codigo === "SUPERADMINISTRADOR" && rol.tipo_alcance === "GLOBAL",
  ) === true;
export function puedeAdministrarUsuario(
  perfil: Perfil | null,
  usuario: Pick<
    z.infer<typeof usuarioSchema>,
    "empresa_id" | "sucursal_id" | "roles"
  >,
) {
  if (!perfil?.permisos.includes("usuario.administrar")) return false;
  if (!perfil.roles.length || esSuperadministrador(perfil)) return true;
  if (usuario.roles.some((rol) => rol.codigo === "SUPERADMINISTRADOR"))
    return false;

  const rolesEnAlcance = perfil.roles.filter(
    (rol) =>
      rol.tipo_alcance === "GLOBAL" ||
      (rol.empresa_id === usuario.empresa_id &&
        (rol.tipo_alcance === "EMPRESA" ||
          rol.sucursal_id === usuario.sucursal_id)),
  );
  if (!rolesEnAlcance.length) return false;
  const soloGestionOperativa =
    rolesEnAlcance.some((rol) => rol.codigo === "GERENTE_OPERACIONES") &&
    !rolesEnAlcance.some((rol) => rol.codigo === "ADMINISTRADOR_CORPORATIVO");
  return (
    !soloGestionOperativa ||
    usuario.roles.every((rol) =>
      ["SOLICITANTE_CORPORATIVO", "REPARTIDOR_CORPORATIVO"].includes(
        rol.codigo,
      ),
    )
  );
}
export const puedeDelegarGlobal = (perfil: Perfil | null) =>
  esSuperadministrador(perfil) ||
  perfil?.roles.some(
    (rol) => rol.codigo === "OPERADOR_RED" && rol.tipo_alcance === "GLOBAL",
  ) === true;
export function puedeDelegarRol(perfil: Perfil | null, codigo: string) {
  if (!perfil) return false;
  if (esSuperadministrador(perfil)) return true;
  if (["SUPERADMINISTRADOR", "ADMINISTRADOR_CORPORATIVO"].includes(codigo))
    return false;
  if (perfil.roles.some((rol) => rol.codigo === "ADMINISTRADOR_CORPORATIVO"))
    return [
      "GERENTE_OPERACIONES",
      "SOLICITANTE_CORPORATIVO",
      "REPARTIDOR_CORPORATIVO",
    ].includes(codigo);
  return true;
}
export const puedeCompletarPerfilMotorista = (perfil: Perfil | null) =>
  perfil?.permisos.includes("repartidor.administrar") === true;
export const puedeEntrarAltaUsuarios = (perfil: Perfil | null) =>
  puedeCrearCuenta(perfil) || puedeCompletarPerfilMotorista(perfil);
export const permisosAltaSucursal = [
  "ubicacion.ver",
  "ubicacion.crear",
  "ubicacion.aprobar",
  "sucursal.administrar",
];
export const permisosUbicacionesYSucursales = ["ubicacion.ver", "sucursal.ver"];
export const puedeConsultarModulo = (
  perfil: Perfil,
  { permisos, algunPermiso }: { permisos: string[]; algunPermiso?: boolean },
) =>
  algunPermiso
    ? permisos.some((permiso) => perfil.permisos.includes(permiso))
    : tieneTodos(perfil, permisos);
export const puedeElegirEmpresa = (perfil: Perfil | null) =>
  Boolean(perfil?.roles.some((r) => r.codigo === "OPERADOR_RED"));
export const puedeElegirEmpresaMotoristas = (perfil: Perfil | null) =>
  Boolean(
    perfil &&
    !perfil.empresa &&
    !perfil.sucursal &&
    !puedeElegirEmpresa(perfil) &&
    tieneTodos(perfil, [
      "repartidor.administrar",
      "vehiculo.administrar",
      "empresa.ver",
    ]) &&
    (!perfil.roles.length || esSuperadministrador(perfil)),
  );
export const empresaDeConsulta = (
  perfil: Perfil | null,
  solicitada?: string | null,
) =>
  puedeElegirEmpresa(perfil) ? (solicitada ?? "") : (perfil?.empresa?.id ?? "");
export const puedeVerReportes = (perfil: Perfil) =>
  tieneTodos(perfil, permisosReporte);
export const puedeDescargarReportes = (perfil: Perfil) =>
  puedeVerReportes(perfil) &&
  perfil.roles.some(
    (r) =>
      (r.tipo_alcance === "GLOBAL" &&
        (puedeElegirEmpresa(perfil) || Boolean(perfil.empresa?.id))) ||
      (!puedeElegirEmpresa(perfil) &&
        ["ADMINISTRADOR_CORPORATIVO", "GERENTE_OPERACIONES"].includes(
          r.codigo,
        ) &&
        r.tipo_alcance === "EMPRESA" &&
        Boolean(perfil.empresa?.id) &&
        r.empresa_id === perfil.empresa?.id),
  );
export const puedeVerGraficaEntregas = (perfil: Perfil) =>
  tieneTodos(perfil, ["empresa.ver", "solicitud.ver", "reporte.ver"]);
export const puedeEntrarReportes = (perfil: Perfil) =>
  puedeVerGraficaEntregas(perfil) || puedeDescargarReportes(perfil);
export const permisosMonitoreo = ["repartidor.ver_ubicacion"];
export const puedeMonitorear = (perfil: Perfil) =>
  tieneTodos(perfil, permisosMonitoreo) &&
  perfil.roles.some(
    (r) =>
      r.tipo_alcance === "GLOBAL" ||
      (!puedeElegirEmpresa(perfil) &&
        r.tipo_alcance === "EMPRESA" &&
        r.empresa_id === perfil.empresa?.id),
  );
// solicitud.ver es administrativo; ver_propias limita la lista en el servidor.
export const puedeVerSolicitudes = (perfil: Perfil) =>
  perfil.permisos.includes("solicitud.ver") ||
  perfil.permisos.includes("solicitud.ver_propias");
export const rutaSolicitudes = (perfil: Perfil) =>
  perfil.permisos.includes("solicitud.ver")
    ? "/solicitudes"
    : "/mis-solicitudes";
export const puedeEntrarAdministracion = (perfil: Perfil) =>
  puedeMonitorear(perfil) ||
  perfil.permisos.some((p) =>
    [
      "reporte.ver",
      "usuario.ver",
      "usuario.administrar",
      "rol.asignar",
      "sucursal.administrar",
      "repartidor.administrar",
      "solicitud.asignar",
      "solicitud.ver",
      "empresa.administrar",
      "ubicacion.aprobar",
      "vehiculo.administrar",
      "configuracion.administrar",
    ].includes(p),
  );
export const puedeEntrar = (perfil: Perfil) =>
  puedeEntrarAdministracion(perfil) ||
  (perfil.permisos.includes("solicitud.crear") &&
    perfil.permisos.includes("solicitud.ver_propias"));
export const modulosAdministrativos = [
  {
    ruta: "solicitudes",
    nombre: "Solicitudes",
    permisos: ["solicitud.ver"],
    descripcion:
      "Solicitudes por sucursal o solicitante y trazabilidad de quién las creó.",
  },
  {
    ruta: "usuarios",
    nombre: "Usuarios y roles",
    permisos: ["usuario.ver"],
    descripcion: "Administración de usuarios y asignaciones de roles.",
  },
  {
    ruta: "motoristas",
    nombre: "Motoristas",
    permisos: ["repartidor.ver"],
    descripcion:
      "Administración de motoristas y consulta de su cupo individual efectivo.",
  },
  {
    ruta: "evidencias",
    nombre: "Evidencias",
    permisos: ["solicitud.ver", "evidencia.ver"],
    descripcion: "Evidencias por fecha, número de orden y motorista asignado.",
  },
  {
    ruta: "empresas",
    nombre: "Empresas",
    permisos: ["empresa.ver"],
    descripcion: "Empresas y sus datos de contacto.",
  },
  {
    ruta: "ubicaciones",
    nombre: "Ubicaciones y sucursales",
    permisos: permisosUbicacionesYSucursales,
    algunPermiso: true,
    descripcion: "Sedes, direcciones y autorizaciones de origen y destino.",
  },
];
export const rutaInicial = (perfil: Perfil) =>
  !puedeEntrarAdministracion(perfil) && puedeVerSolicitudes(perfil)
    ? "/mis-solicitudes"
    : puedeVerReportes(perfil)
      ? "/resumenes"
      : `/${modulosAdministrativos.find((m) => puedeConsultarModulo(perfil, m))?.ruta ?? "administracion"}`;
