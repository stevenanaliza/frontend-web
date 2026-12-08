import { useEsperaReintento } from "./useEsperaReintento";
import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Link,
  NavLink,
  Navigate,
  Outlet,
  Route,
  Routes,
  useParams,
  useLocation,
} from "react-router-dom";
import {
  BarChart3,
  Building2,
  ChevronRight,
  FileText,
  FileSpreadsheet,
  Layers3,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PackageSearch,
  ShieldCheck,
  Truck,
  Users,
  UserRound,
  MapPin,
  LayoutGrid,
  Utensils,
  X,
} from "lucide-react";
import { useAuth } from "./auth";
import { api } from "./api";
import { Cargando, ErrorVista, Panel, Vacio } from "./componentes";
import { Login, Marca } from "./Login";
import { LimiteModulo } from "./LimiteModulo";
import {
  modulosAdministrativos,
  permisosUbicacionesYSucursales,
  puedeConsultarModulo,
  puedeEntrar,
  puedeEntrarAdministracion,
  puedeVerSolicitudes,
  puedeVerReportes,
  puedeEntrarReportes,
  rutaInicial,
  permisosMonitoreo,
  puedeMonitorear,
} from "./permisos";
// Las pantallas administrativas solo se descargan al abrirlas con permiso.
const Resumenes = lazy(() =>
  import("./Resumenes").then((m) => ({ default: m.Resumenes })),
);
const Reportes = lazy(() =>
  import("./Reportes").then((m) => ({ default: m.Reportes })),
);
const DetalleMotorista = lazy(() =>
  import("./DetalleMotorista").then((m) => ({ default: m.DetalleMotorista })),
);
const Solicitudes = lazy(() =>
  import("./Solicitudes").then((m) => ({ default: m.Solicitudes })),
);
const MisSolicitudes = lazy(() =>
  import("./MisSolicitudes").then((m) => ({ default: m.MisSolicitudes })),
);
const DetalleSolicitud = lazy(() =>
  import("./Solicitudes").then((m) => ({ default: m.DetalleSolicitud })),
);
const Motoristas = lazy(() =>
  import("./Motoristas").then((m) => ({ default: m.Motoristas })),
);
const Usuarios = lazy(() =>
  import("./DirectorioUsuarios").then((m) => ({ default: m.Usuarios })),
);
const DetalleUsuario = lazy(() =>
  import("./Usuarios").then((m) => ({ default: m.DetalleUsuario })),
);
const Evidencias = lazy(() =>
  import("./evidencias").then((m) => ({ default: m.Evidencias })),
);
const MiCuenta = lazy(() =>
  import("./GestionUsuarios").then((m) => ({ default: m.MiCuenta })),
);
const NuevoUsuario = lazy(() =>
  import("./GestionUsuarios").then((m) => ({ default: m.NuevoUsuario })),
);
const NuevaSolicitud = lazy(() =>
  import("./NuevaSolicitud").then((m) => ({ default: m.NuevaSolicitud })),
);
const Empresas = lazy(() =>
  import("./Organizacion").then((m) => ({ default: m.Empresas })),
);
const Ubicaciones = lazy(() =>
  import("./Organizacion").then((m) => ({ default: m.Ubicaciones })),
);
const Administracion = lazy(() =>
  import("./Administracion").then((m) => ({ default: m.Administracion })),
);
const LimitesMotoristas = lazy(() =>
  import("./LimitesMotoristas").then((m) => ({ default: m.LimitesMotoristas })),
);
const Monitorear = lazy(() => import("./Monitorear"));
const Almuerzos = lazy(() => import("./PaginaAlmuerzos"));
const iconos = [PackageSearch, Users, Truck, FileText, Building2, MapPin];

function Proteccion() {
  const { perfil } = useAuth();
  if (!perfil) return <Navigate to="/iniciar-sesion" replace />;
  if (!puedeEntrar(perfil))
    return (
      <main className="acceso-denegado">
        <Marca />
        <Panel titulo="Acceso no disponible">
          <Vacio
            titulo="Tu cuenta no tiene acceso al panel"
            texto="Solicita a un administrador que revise tus permisos para usar VitaGo Corporate en la web."
          />
          <CerrarSesion />
        </Panel>
      </main>
    );
  return <Outlet />;
}
function CerrarSesion({ alFallar }: { alFallar?: () => void }) {
  const { cerrar } = useAuth();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<unknown>(null);
  return (
    <div className="cerrar-sesion">
      {error != null && <ErrorVista error={error} />}
      <button
        className="boton secundario"
        disabled={ocupado}
        title="Cerrar sesión"
        onClick={async () => {
          setOcupado(true);
          setError(null);
          try {
            await cerrar();
          } catch (e) {
            setError(e);
            alFallar?.();
          } finally {
            setOcupado(false);
          }
        }}
      >
        <LogOut size={17} aria-hidden="true" />
        <span className="sidebar-texto">
          {ocupado ? "Cerrando sesión…" : "Cerrar sesión"}
        </span>
      </button>
      {error != null && (
        <button className="boton texto" onClick={() => api.limpiar()}>
          Salir de este navegador
        </button>
      )}
    </div>
  );
}
function Estructura() {
  const { perfil } = useAuth();
  const [menu, setMenu] = useState(false);
  const [menuCompacto, setMenuCompacto] = useState(false);
  const navegacion = useRef<HTMLElement>(null);
  const abrir = useRef<HTMLButtonElement>(null);
  const ubicacion = useLocation();
  useEffect(() => {
    document.getElementById("contenido")?.focus();
    window.scrollTo({ top: 0, left: 0 });
  }, [ubicacion.pathname]);
  useEffect(() => {
    if (!menu) return;
    navegacion.current
      ?.querySelector<HTMLButtonElement>(".cerrar-menu")
      ?.focus();
    const anterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function cerrarConEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenu(false);
        requestAnimationFrame(() => abrir.current?.focus());
      }
    }
    const media = window.matchMedia("(min-width: 1025px)");
    const ajustar = () => {
      if (media.matches) setMenu(false);
    };
    media.addEventListener("change", ajustar);
    document.addEventListener("keydown", cerrarConEscape);
    return () => {
      document.body.style.overflow = anterior;
      document.removeEventListener("keydown", cerrarConEscape);
      media.removeEventListener("change", ajustar);
    };
  }, [menu]);
  if (!perfil) return null;
  const accionMenu = menuCompacto
    ? "Expandir menú lateral"
    : "Contraer menú lateral";
  return (
    <div className={`app${menuCompacto ? " menu-compacto" : ""}`}>
      <a className="saltar" href="#contenido">
        Saltar al contenido
      </a>
      {menu && (
        <button
          className="fondo-menu"
          aria-label="Cerrar navegación"
          onClick={() => {
            setMenu(false);
            requestAnimationFrame(() => abrir.current?.focus());
          }}
        />
      )}
      <aside
        id="navegacion-principal"
        ref={navegacion}
        className={`sidebar ${menu ? "abierto" : ""}`}
        onKeyDown={(event) => {
          if (!menu || event.key !== "Tab") return;
          const elementos = navegacion.current?.querySelectorAll<HTMLElement>(
            'a[href], button:not(:disabled), [tabindex="0"]',
          );
          if (!elementos?.length) return;
          const primero = elementos[0],
            ultimo = elementos[elementos.length - 1];
          if (event.shiftKey && document.activeElement === primero) {
            event.preventDefault();
            ultimo.focus();
          }
          if (!event.shiftKey && document.activeElement === ultimo) {
            event.preventDefault();
            primero.focus();
          }
        }}
      >
        <div className="sidebar-marca">
          <Marca />
          <button
            className="boton icono cerrar-menu"
            aria-label="Cerrar navegación"
            onClick={() => {
              setMenu(false);
              requestAnimationFrame(() => abrir.current?.focus());
            }}
          >
            <X size={20} />
          </button>
          <button
            type="button"
            className="boton icono ajustar-menu"
            aria-label={accionMenu}
            title={accionMenu}
            aria-controls="navegacion-principal"
            aria-expanded={!menuCompacto}
            onClick={() => setMenuCompacto((compacto) => !compacto)}
          >
            {menuCompacto ? (
              <PanelLeftOpen size={20} aria-hidden="true" />
            ) : (
              <PanelLeftClose size={20} aria-hidden="true" />
            )}
          </button>
        </div>
        <div className="empresa-contexto">
          <span className="empresa-icono">
            <Building2 size={20} aria-hidden="true" />
          </span>
          <div>
            <strong>{perfil.empresa?.nombre ?? "Administración global"}</strong>
            <span>Entorno Corporate</span>
          </div>
        </div>
        <nav aria-label="Navegación principal">
          {puedeEntrarAdministracion(perfil) && (
            <NavLink
              onClick={() => setMenu(false)}
              to="/administracion"
              title="Administración"
            >
              <LayoutGrid size={19} aria-hidden="true" />
              <span className="sidebar-texto">Administración</span>
            </NavLink>
          )}
          {!perfil.permisos.includes("solicitud.ver") &&
            perfil.permisos.includes("solicitud.ver_propias") && (
              <>
                <NavLink
                  onClick={() => setMenu(false)}
                  to="/mis-solicitudes"
                  title="Mis solicitudes"
                >
                  <PackageSearch size={19} aria-hidden="true" />
                  <span className="sidebar-texto">Mis solicitudes</span>
                </NavLink>
                {perfil.permisos.includes("solicitud.crear") && (
                  <NavLink
                    onClick={() => setMenu(false)}
                    to="/solicitudes/nueva"
                    title="Crear solicitud"
                  >
                    <FileText size={19} aria-hidden="true" />
                    <span className="sidebar-texto">Crear solicitud</span>
                  </NavLink>
                )}
              </>
            )}
          {puedeMonitorear(perfil) && (
            <NavLink
              onClick={() => setMenu(false)}
              to="/monitorear"
              title="Monitorear"
            >
              <MapPin size={19} aria-hidden="true" />
              <span className="sidebar-texto">Monitorear</span>
            </NavLink>
          )}
          {perfil.permisos.includes("repartidor.ver") && (
            <NavLink
              onClick={() => setMenu(false)}
              to="/almuerzos"
              title="Almuerzos"
            >
              <Utensils size={19} aria-hidden="true" />
              <span className="sidebar-texto">Almuerzos</span>
            </NavLink>
          )}
          {(puedeVerReportes(perfil) || puedeEntrarReportes(perfil)) && (
            <>
              <p className="nav-etiqueta">Operación</p>
              {puedeVerReportes(perfil) && (
                <NavLink
                  onClick={() => setMenu(false)}
                  to="/resumenes"
                  title="Resumen diario"
                >
                  <BarChart3 size={19} aria-hidden="true" />
                  <span className="sidebar-texto">Resumen diario</span>
                </NavLink>
              )}
              {puedeEntrarReportes(perfil) && (
                <NavLink
                  onClick={() => setMenu(false)}
                  to="/reportes"
                  title="Reportes"
                >
                  <FileSpreadsheet size={19} aria-hidden="true" />
                  <span className="sidebar-texto">Reportes</span>
                </NavLink>
              )}
            </>
          )}
          {(perfil.permisos.includes("empresa.ver") ||
            (perfil.permisos.includes("configuracion.administrar") &&
              perfil.roles.some((r) => r.tipo_alcance === "GLOBAL"))) && (
            <NavLink
              onClick={() => setMenu(false)}
              title="Límites de motoristas"
              to={
                perfil.permisos.includes("empresa.ver")
                  ? "/limites-motoristas"
                  : "/limites-motoristas?alcance=RED"
              }
            >
              <Layers3 size={19} aria-hidden="true" />
              <span className="sidebar-texto">Límites de motoristas</span>
            </NavLink>
          )}
          {modulosAdministrativos.some((m) =>
            puedeConsultarModulo(perfil, m),
          ) && <p className="nav-etiqueta siguientes">Administración</p>}
          {modulosAdministrativos.map((m, i) => {
            const Icono = iconos[i];
            return (
              puedeConsultarModulo(perfil, m) && (
                <NavLink
                  key={m.ruta}
                  onClick={() => setMenu(false)}
                  to={`/${m.ruta}`}
                  title={m.nombre}
                >
                  <Icono size={19} aria-hidden="true" />
                  <span className="sidebar-texto">{m.nombre}</span>
                </NavLink>
              )
            );
          })}
        </nav>
        <div className="sidebar-inferior">
          <div className="seguridad">
            <ShieldCheck size={19} aria-hidden="true" />
            <p>
              Acceso protegido
              <small>Permisos verificados por el servidor</small>
            </p>
          </div>
          <div className="usuario-sidebar">
            <span className="avatar">
              {perfil.usuario.nombres.charAt(0)}
              {perfil.usuario.apellidos.charAt(0)}
            </span>
            <div>
              <strong>
                {perfil.usuario.nombres} {perfil.usuario.apellidos}
              </strong>
              <small>
                {perfil.roles.map((r) => r.nombre).join(", ") ||
                  "Sin roles asignados"}
              </small>
            </div>
          </div>
          <Link
            className="boton texto sidebar-cuenta"
            to="/mi-cuenta"
            title="Mi cuenta y contraseña"
            onClick={() => setMenu(false)}
          >
            <UserRound size={17} aria-hidden="true" />
            <span className="sidebar-texto">Mi cuenta y contraseña</span>
          </Link>
          <CerrarSesion alFallar={() => setMenuCompacto(false)} />
        </div>
      </aside>
      <div className="app-principal" inert={menu}>
        <header className="barra-superior">
          <div>
            <button
              ref={abrir}
              className="boton icono abrir-menu"
              aria-label="Abrir navegación"
              aria-controls="navegacion-principal"
              aria-expanded={menu}
              onClick={() => setMenu(true)}
            >
              <Menu size={21} />
            </button>
            <Layers3 size={17} aria-hidden="true" />
            <span>
              {puedeEntrarAdministracion(perfil)
                ? "Administración"
                : "Mis solicitudes"}
            </span>
            <ChevronRight size={14} aria-hidden="true" />
            <strong>Corporate</strong>
          </div>
          <span className="entorno">
            <span className="punto" />
            Entorno independiente
          </span>
        </header>
        <main id="contenido" tabIndex={-1}>
          <LimiteModulo key={ubicacion.pathname}>
            <Suspense fallback={<Cargando texto="Abriendo módulo…" />}>
              <Outlet />
            </Suspense>
          </LimiteModulo>
        </main>
        <footer className="app-pie">
          <span>VitaGo Corporate</span>
          <span>Gestión de traslados</span>
        </footer>
      </div>
    </div>
  );
}
function ProteccionResumenes() {
  const { perfil } = useAuth();
  return perfil && puedeVerReportes(perfil) ? (
    <Outlet />
  ) : (
    <>
      <div className="pagina-cabecera">
        <div>
          <span className="sobrelinea">OPERACIÓN</span>
          <h1>Resumen diario</h1>
        </div>
      </div>
      <Panel titulo="Permisos insuficientes">
        <Vacio
          titulo="No tienes acceso al resumen diario"
          texto="Este módulo requiere los permisos de motoristas, reportes, solicitudes, jornadas y evidencias. El administrador debe revisar también su alcance."
        />
      </Panel>
    </>
  );
}
function ProteccionSolicitud() {
  const { perfil } = useAuth();
  return perfil && puedeVerSolicitudes(perfil) ? (
    <Outlet />
  ) : (
    <Panel titulo="Permisos insuficientes">
      <Vacio
        titulo="No tienes acceso a esta solicitud"
        texto="Tu cuenta necesita permiso para consultar sus solicitudes."
      />
    </Panel>
  );
}
function ProteccionAdministracion({ children }: { children: ReactNode }) {
  const { perfil } = useAuth();
  return perfil && puedeEntrarAdministracion(perfil) ? (
    children
  ) : (
    <Panel titulo="Permisos insuficientes">
      <Vacio
        titulo="No tienes acceso a administración"
        texto="Desde tu cuenta puedes crear y consultar tus solicitudes."
      />
    </Panel>
  );
}
function ProteccionReportes({ children }: { children: ReactNode }) {
  const { perfil } = useAuth();
  return perfil && puedeEntrarReportes(perfil) ? (
    children
  ) : (
    <>
      <div className="pagina-cabecera">
        <div>
          <h1>Reportes</h1>
        </div>
      </div>
      <Panel titulo="Permisos insuficientes">
        <Vacio
          titulo="No tienes acceso a los reportes"
          texto="Solicita a un administrador que revise los permisos y el alcance de tu cuenta."
        />
      </Panel>
    </>
  );
}
function ModuloAnterior() {
  const { modulo } = useParams();
  const { perfil } = useAuth();
  const actual = modulosAdministrativos.find((m) => m.ruta === modulo);
  if (!actual || !perfil || !puedeConsultarModulo(perfil, actual))
    return <NoEncontrado />;
  return <Navigate to={`/${actual.ruta}`} replace />;
}
function SucursalesAnterior() {
  const { search, hash } = useLocation();
  const params = new URLSearchParams(search);
  params.delete("vincular");
  if (params.get("crear") !== "1" && !params.has("categoria"))
    params.set("categoria", "SUCURSAL");
  const pagina = params.get("pagina");
  if (pagina) params.set("pagina_sucursales", pagina);
  params.delete("pagina");
  return (
    <Navigate
      to={{ pathname: "/ubicaciones", search: params.toString(), hash }}
      replace
    />
  );
}
function ProteccionModulo({
  permisos,
  algunPermiso,
  children,
}: {
  permisos: string[];
  algunPermiso?: boolean;
  children: ReactNode;
}) {
  const { perfil } = useAuth();
  return perfil && puedeConsultarModulo(perfil, { permisos, algunPermiso }) ? (
    children
  ) : (
    <Panel titulo="Permisos insuficientes">
      <Vacio
        titulo="No tienes acceso a este módulo"
        texto="Solicita a un administrador que revise tus permisos y su alcance."
      />
    </Panel>
  );
}
function Inicio() {
  const { perfil } = useAuth();
  return (
    <Navigate to={perfil ? rutaInicial(perfil) : "/iniciar-sesion"} replace />
  );
}
function NoEncontrado() {
  const { perfil } = useAuth();
  return (
    <div className="estado">
      <h1>Página no disponible</h1>
      <p>La dirección no existe o no está disponible para tu cuenta.</p>
      <Link className="boton primario" to={perfil ? rutaInicial(perfil) : "/"}>
        Volver al inicio
      </Link>
    </div>
  );
}
export function App() {
  const { cargando, error, recuperar, perfil } = useAuth();
  const espera = useEsperaReintento(error);
  if (cargando)
    return (
      <main className="pantalla-carga">
        <Marca />
        <Cargando texto="Recuperando sesión y permisos…" />
      </main>
    );
  if (error && api.tieneSesion() && !perfil)
    return (
      <main className="acceso-denegado">
        <Marca />
        <h1>No pudimos cargar tu perfil</h1>
        <p>
          La sesión está guardada, pero no se pudo consultar tu perfil y tus
          permisos. Puedes reintentar esa consulta sin volver a introducir la
          contraseña.
        </p>
        <ErrorVista error={error} />
        <button
          className="boton primario"
          disabled={espera > 0}
          onClick={() => void recuperar()}
        >
          Reintentar perfil
        </button>
        <button className="boton secundario" onClick={() => api.limpiar()}>
          Volver al inicio de sesión
        </button>
      </main>
    );
  return (
    <Routes>
      <Route path="/iniciar-sesion" element={<Login />} />
      <Route element={<Proteccion />}>
        <Route element={<Estructura />}>
          <Route path="/limites-motoristas" element={<LimitesMotoristas />} />
          <Route
            path="/administracion"
            element={
              <ProteccionAdministracion>
                <Administracion />
              </ProteccionAdministracion>
            }
          />
          <Route
            path="/almuerzos"
            element={
              <ProteccionModulo permisos={["repartidor.ver"]}>
                <Suspense fallback={<Cargando texto="Abriendo almuerzos…" />}>
                  <Almuerzos />
                </Suspense>
              </ProteccionModulo>
            }
          />
          <Route
            path="/monitorear"
            element={
              <ProteccionModulo permisos={permisosMonitoreo}>
                <Suspense fallback={<Cargando texto="Preparando monitoreo…" />}>
                  <Monitorear />
                </Suspense>
              </ProteccionModulo>
            }
          />
          <Route
            path="/solicitudes/nueva"
            element={
              <ProteccionModulo permisos={["solicitud.crear"]}>
                <NuevaSolicitud />
              </ProteccionModulo>
            }
          />
          <Route
            path="/mis-solicitudes"
            element={
              <ProteccionModulo permisos={["solicitud.ver_propias"]}>
                <MisSolicitudes />
              </ProteccionModulo>
            }
          />
          <Route
            path="/empresas"
            element={
              <ProteccionModulo permisos={["empresa.ver"]}>
                <Empresas />
              </ProteccionModulo>
            }
          />
          <Route
            path="/ubicaciones"
            element={
              <ProteccionModulo
                permisos={permisosUbicacionesYSucursales}
                algunPermiso
              >
                <Ubicaciones />
              </ProteccionModulo>
            }
          />
          <Route
            path="/vehiculos"
            element={<Navigate to="/motoristas" replace />}
          />
          <Route element={<ProteccionResumenes />}>
            <Route path="/resumenes" element={<Resumenes />} />
            <Route path="/motoristas/:id" element={<DetalleMotorista />} />
          </Route>
          <Route
            path="/reportes"
            element={
              <ProteccionReportes>
                <Reportes />
              </ProteccionReportes>
            }
          />
          <Route
            path="/solicitudes"
            element={
              <ProteccionModulo permisos={["solicitud.ver"]}>
                <Solicitudes />
              </ProteccionModulo>
            }
          />
          <Route element={<ProteccionSolicitud />}>
            <Route path="/solicitudes/:id" element={<DetalleSolicitud />} />
          </Route>
          <Route
            path="/motoristas"
            element={
              <ProteccionModulo permisos={["repartidor.ver"]}>
                <Motoristas />
              </ProteccionModulo>
            }
          />
          <Route
            path="/usuarios"
            element={
              <ProteccionModulo permisos={["usuario.ver"]}>
                <Usuarios />
              </ProteccionModulo>
            }
          />
          <Route path="/usuarios/nuevo" element={<NuevoUsuario />} />
          <Route path="/mi-cuenta" element={<MiCuenta />} />
          <Route
            path="/usuarios/:id"
            element={
              <ProteccionModulo permisos={["usuario.ver"]}>
                <DetalleUsuario />
              </ProteccionModulo>
            }
          />
          <Route path="/sucursales" element={<SucursalesAnterior />} />
          <Route
            path="/evidencias"
            element={
              <ProteccionModulo permisos={["solicitud.ver", "evidencia.ver"]}>
                <Evidencias />
              </ProteccionModulo>
            }
          />
          <Route path="/modulos/sucursales" element={<SucursalesAnterior />} />
          <Route
            path="/modulos/:modulo"
            element={
              <ProteccionAdministracion>
                <ModuloAnterior />
              </ProteccionAdministracion>
            }
          />
          <Route path="/" element={<Inicio />} />
          <Route path="*" element={<NoEncontrado />} />
        </Route>
      </Route>
    </Routes>
  );
}
