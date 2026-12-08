import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useAuth } from "./auth";
import { Cabecera } from "./admin-comunes";
import {
  permisosUbicacionesYSucursales,
  puedeConsultarModulo,
  puedeEntrarAltaUsuarios,
  permisosMonitoreo,
  puedeMonitorear,
  puedeElegirEmpresa,
} from "./permisos";

const acciones = [
  {
    nombre: "Revisar almuerzos",
    ruta: "/almuerzos?en_almuerzo=true",
    permisos: ["repartidor.ver"],
    texto: "Motoristas en almuerzo y hora de inicio reportada.",
  },
  {
    nombre: "Monitorear",
    ruta: "/monitorear",
    permisos: permisosMonitoreo,
    texto:
      "Jornada vigente, ubicación reportada y carga autorizada de los motoristas.",
  },
  {
    nombre: "Crear solicitud",
    ruta: "/solicitudes/nueva",
    permisos: ["solicitud.crear", "solicitud.ver"],
    texto: "Traslados, tubos, frascos, prioridad y destino.",
  },
  {
    nombre: "Crear usuario",
    ruta: "/usuarios/nuevo",
    permisos: [],
    texto: "Alta de cuentas y perfiles de motorista.",
  },
  {
    nombre: "Ubicaciones y sucursales",
    ruta: "/ubicaciones",
    permisos: permisosUbicacionesYSucursales,
    algunPermiso: true,
    texto:
      "Consulta sedes, registra direcciones y gestiona sus autorizaciones.",
  },
  {
    nombre: "Gestionar usuarios y roles",
    ruta: "/usuarios",
    permisos: ["usuario.ver"],
    texto: "Datos de cuenta, permisos, roles y contraseñas.",
  },
  {
    nombre: "Consultar empresas",
    ruta: "/empresas",
    permisos: ["empresa.ver"],
    texto: "Datos de organizaciones y acceso a sus sedes y flotas.",
  },
  {
    nombre: "Límites de motoristas",
    ruta: "/limites-motoristas",
    permisos: ["empresa.ver"],
    texto:
      "Configuración compartida de tubos, frascos y solicitudes, con cupo individual por motorista.",
  },
];
export function Administracion() {
  const { perfil } = useAuth();
  if (!perfil) return null;
  return (
    <>
      <Cabecera
        titulo="Administración"
        texto="Crea y gestiona los registros de VitaGo dentro de tu alcance autorizado."
      />
      <div className="acciones-admin">
        {puedeElegirEmpresa(perfil) &&
          !perfil.permisos.includes("empresa.ver") &&
          perfil.permisos.includes("configuracion.administrar") &&
          perfil.roles.some((r) => r.tipo_alcance === "GLOBAL") && (
            <Link
              className="panel acceso-admin"
              to="/limites-motoristas?alcance=RED"
            >
              <div>
                <h2>Límites generales de Network</h2>
                <p>
                  Configura el cupo individual de todos los motoristas de la
                  red.
                </p>
              </div>
              <ArrowRight size={20} aria-hidden="true" />
            </Link>
          )}
        {acciones
          .filter((a) =>
            a.ruta === "/usuarios/nuevo"
              ? puedeEntrarAltaUsuarios(perfil)
              : puedeConsultarModulo(perfil, a) &&
                (a.nombre !== "Monitorear" || puedeMonitorear(perfil)),
          )
          .map((a) => (
            <Link key={a.nombre} className="panel acceso-admin" to={a.ruta}>
              <div>
                <h2>{a.nombre}</h2>
                <p>{a.texto}</p>
              </div>
              <ArrowRight size={20} aria-hidden="true" />
            </Link>
          ))}
      </div>
    </>
  );
}
