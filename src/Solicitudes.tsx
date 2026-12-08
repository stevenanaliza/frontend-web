import { cantidad, numeroOrdenes } from "./carga";
import {
  Link,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  ClipboardList,
  Clock3,
  RefreshCw,
  UserRound,
  Package,
} from "lucide-react";
import { useAuth } from "./auth";
import { api, parsear } from "./api";
import {
  detalleSolicitudSchema,
  estadosSolicitud,
  grupoSolicitanteSchema,
  grupoSucursalSchema,
  modalidadesSolicitud,
  solicitudSchema,
  type GrupoSolicitud,
} from "./contratos-admin";
import {
  Cabecera,
  Filtros,
  TablaRemota,
  usePaginaRemota,
} from "./admin-comunes";
import {
  Cargando,
  ErrorVista,
  Etiqueta,
  Panel,
  fechaHora,
  numero,
  useConsulta,
} from "./componentes";
import { EvidenciasSolicitud } from "./evidencias";
import { OperacionesSolicitud } from "./OperacionesSolicitud";
import { HistorialSolicitud } from "./HistorialSolicitud";
import { PendientesAsignacion } from "./PendientesAsignacion";
import { Exito } from "./formularios";
import { zonaHonduras } from "./ordenes-evidencias";
import { useState } from "react";
import {
  empresaDeConsulta,
  puedeElegirEmpresa,
  rutaSolicitudes,
} from "./permisos";
import "./Solicitudes.css";

type Agrupacion = "sucursal" | "solicitante";
type VistaSolicitudes = "recientes" | "atender" | Agrupacion;

const filtrosAtencion = [
  { clave: "sin-asignar", nombre: "Sin asignar", estado: "PENDING" },
  { clave: "prioritarias", nombre: "Prioritarias", prioridad: "PRIORITY" },
  {
    clave: "recoleccion-fallida",
    nombre: "Recolección fallida",
    estado: "PICKUP_FAILED",
  },
  {
    clave: "entrega-fallida",
    nombre: "Entrega fallida",
    estado: "DELIVERY_FAILED",
  },
];
type FiltroAtencion = (typeof filtrosAtencion)[number];

export function Solicitudes() {
  const { perfil } = useAuth();
  const [params, setParams] = useSearchParams();
  const por = params.get("por");
  const tieneGrupoAnterior =
    por === null && (params.has("grupo") || params.has("pagina_grupos"));
  const vista: VistaSolicitudes =
    por === "solicitante" || por === "atender"
      ? por
      : por === "sucursal" || tieneGrupoAnterior
        ? "sucursal"
        : "recientes";
  const empresa = empresaDeConsulta(perfil, params.get("empresa_id"));
  const atencion =
    vista === "atender"
      ? (filtrosAtencion.find(
          (filtro) => filtro.clave === params.get("atencion"),
        ) ?? filtrosAtencion[0])
      : undefined;
  function cambiarVista(valor: VistaSolicitudes) {
    if (valor === vista) return;
    const siguiente = new URLSearchParams(params);
    if (valor === "recientes") siguiente.delete("por");
    else siguiente.set("por", valor);
    [
      "grupo",
      "nombre_grupo",
      "pagina",
      "pagina_grupos",
      "estado",
      "prioridad",
      "atencion",
      "solo_con_demora",
      "sucursal_id",
      "nombre_sucursal",
    ].forEach((k) => siguiente.delete(k));
    setParams(siguiente);
  }
  function cambiarAtencion(clave: string) {
    if (clave === atencion?.clave) return;
    const siguiente = new URLSearchParams(params);
    siguiente.set("atencion", clave);
    ["pagina", "solo_con_demora", "sucursal_id", "nombre_sucursal"].forEach(
      (campo) => siguiente.delete(campo),
    );
    setParams(siguiente);
  }
  return (
    <>
      <Cabecera
        titulo="Solicitudes"
        texto="Revisa quién solicitó cada traslado y en qué estado está."
        accion={
          perfil?.permisos.includes("solicitud.crear") ? (
            <Link className="boton primario" to="/solicitudes/nueva">
              Crear solicitud
            </Link>
          ) : undefined
        }
      />
      <div
        className="grupo-modo vistas-solicitudes"
        role="group"
        aria-label="Vistas de solicitudes"
      >
        <button
          className={`boton ${vista === "recientes" ? "primario" : "secundario"}`}
          aria-pressed={vista === "recientes"}
          onClick={() => cambiarVista("recientes")}
        >
          <Clock3 size={17} aria-hidden="true" />
          Más recientes
        </button>
        <button
          className={`boton ${vista === "atender" ? "primario" : "secundario"}`}
          aria-pressed={vista === "atender"}
          onClick={() => cambiarVista("atender")}
        >
          <ClipboardList size={17} aria-hidden="true" />
          Por atender
        </button>
        <button
          className={`boton ${vista === "sucursal" ? "primario" : "secundario"}`}
          aria-pressed={vista === "sucursal"}
          onClick={() => cambiarVista("sucursal")}
        >
          <Building2 size={17} aria-hidden="true" />
          Por sucursal
        </button>
        <button
          className={`boton ${vista === "solicitante" ? "primario" : "secundario"}`}
          aria-pressed={vista === "solicitante"}
          onClick={() => cambiarVista("solicitante")}
        >
          <UserRound size={17} aria-hidden="true" />
          Por solicitante
        </button>
      </div>
      {atencion && (
        <div
          className="filtros-atencion"
          role="group"
          aria-label="Filtros por atender"
        >
          {filtrosAtencion.map(({ clave, nombre }) => (
            <button
              key={clave}
              type="button"
              className="boton secundario"
              aria-pressed={atencion.clave === clave}
              onClick={() => cambiarAtencion(clave)}
            >
              {nombre}
            </button>
          ))}
        </div>
      )}
      {vista === "sucursal" || vista === "solicitante" ? (
        <AgrupacionesSolicitudes empresa={empresa} por={vista} />
      ) : atencion?.clave === "sin-asignar" &&
        perfil?.permisos.includes("solicitud.asignar") ? (
        <PendientesAsignacion empresa={empresa} />
      ) : (
        <ListadoSolicitudes empresa={empresa} atencion={atencion} />
      )}
    </>
  );
}

function ActualizarSolicitudes({
  consulta,
}: {
  consulta: { cargando: boolean; recargar: () => void };
}) {
  return (
    <button
      type="button"
      className="boton secundario"
      disabled={consulta.cargando}
      onClick={consulta.recargar}
    >
      <RefreshCw size={16} aria-hidden="true" />
      Actualizar
    </button>
  );
}

function AgrupacionesSolicitudes({
  empresa,
  por,
}: {
  empresa: string;
  por: Agrupacion;
}) {
  const { perfil } = useAuth();
  const [params, setParams] = useSearchParams();
  const seleccion = params.get("grupo");
  const nombre = params.get("nombre_grupo");
  const grupos = usePaginaRemota<GrupoSolicitud>(
    "/api/v1/solicitudes/agrupaciones/",
    por === "sucursal" ? grupoSucursalSchema : grupoSolicitanteSchema,
    { por, empresa_id: empresa },
    "grupos",
  );
  function seleccionar(
    id: string | null,
    empresaId: string,
    nombreGrupo: string,
  ) {
    const siguiente = new URLSearchParams(params);
    siguiente.set("por", por);
    if (puedeElegirEmpresa(perfil)) siguiente.set("empresa_id", empresaId);
    else siguiente.delete("empresa_id");
    siguiente.set("grupo", id ?? "sin-sucursal");
    siguiente.set("nombre_grupo", nombreGrupo);
    siguiente.delete("pagina");
    siguiente.delete("pagina_grupos");
    setParams(siguiente);
  }
  return (
    <>
      <Filtros empresa error={grupos.error} conservar={["por"]} />
      <Panel
        extra={<ActualizarSolicitudes consulta={grupos} />}
        titulo={
          por === "sucursal"
            ? "Sucursales con solicitudes"
            : "Personas solicitantes"
        }
      >
        <TablaRemota
          consulta={grupos}
          tituloVacio="No hay grupos de solicitudes en tu alcance"
        >
          {(items) => (
            <div
              className="tabla-scroll"
              role="region"
              aria-label="Grupos de solicitudes"
              tabIndex={0}
            >
              <table>
                <thead>
                  <tr>
                    <th>{por === "sucursal" ? "Sucursal" : "Solicitante"}</th>
                    <th>Empresa</th>
                    <th>Solicitudes</th>
                    <th>Consulta</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((grupo) => {
                    const deSucursal = "sucursal_id" in grupo;
                    const id = deSucursal
                      ? grupo.sucursal_id
                      : grupo.solicitada_por_id;
                    const titulo = deSucursal
                      ? (grupo.sucursal_nombre ?? "Sin sucursal")
                      : `${grupo.solicitante_nombres} ${grupo.solicitante_apellidos}`;
                    return (
                      <tr
                        key={`${grupo.empresa_id}:${id ?? "sin-sucursal"}`}
                        className={
                          seleccion === (id ?? "sin-sucursal")
                            ? "fila-seleccionada"
                            : ""
                        }
                      >
                        <td>
                          <strong>{titulo}</strong>
                        </td>
                        <td>{grupo.empresa_nombre}</td>
                        <td>{numero(grupo.total)}</td>
                        <td>
                          <button
                            className="boton secundario"
                            onClick={() =>
                              seleccionar(id, grupo.empresa_id, titulo)
                            }
                          >
                            Ver solicitudes
                            <ArrowRight size={16} aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </TablaRemota>
      </Panel>
      {seleccion && empresa ? (
        <ListadoSolicitudes
          key={`${por}:${empresa}:${seleccion}`}
          empresa={empresa}
          agrupacion={{
            por,
            grupo: seleccion,
            titulo: nombre ?? "Grupo seleccionado",
          }}
        />
      ) : (
        <div className="nota-informativa">
          <Package size={19} aria-hidden="true" />
          <p>
            Selecciona un grupo para consultar sus solicitudes. Cada lista
            conserva su paginación del servidor.
          </p>
        </div>
      )}
    </>
  );
}
function ListadoSolicitudes({
  empresa,
  agrupacion,
  atencion,
}: {
  empresa: string;
  agrupacion?: { por: Agrupacion; grupo: string; titulo: string };
  atencion?: FiltroAtencion;
}) {
  const [params, setParams] = useSearchParams();
  const filtros: Record<string, string> = {
    empresa_id: empresa,
    estado: atencion ? (atencion.estado ?? "") : (params.get("estado") ?? ""),
    prioridad: atencion
      ? (atencion.prioridad ?? "")
      : (params.get("prioridad") ?? ""),
  };
  if (agrupacion) {
    const { por, grupo } = agrupacion;
    if (por === "solicitante") filtros.solicitada_por_id = grupo;
    else if (grupo === "sin-sucursal") filtros.sin_sucursal = "true";
    else filtros.sucursal_id = grupo;
  }
  const solicitudes = usePaginaRemota(
    "/api/v1/solicitudes/",
    solicitudSchema,
    filtros,
  );
  return (
    <div className={agrupacion ? "seccion-grupo" : undefined}>
      {agrupacion && (
        <Cabecera
          titulo={agrupacion.titulo}
          nivel={2}
          texto="El solicitante identifica a la persona que creó cada solicitud."
          recargar={solicitudes.recargar}
          cargando={solicitudes.cargando}
          accion={
            <button
              className="boton texto"
              onClick={() => {
                const nuevo = new URLSearchParams(params);
                nuevo.set("por", agrupacion.por);
                [
                  "grupo",
                  "nombre_grupo",
                  "pagina",
                  "estado",
                  "prioridad",
                ].forEach((k) => nuevo.delete(k));
                setParams(nuevo);
              }}
            >
              Cerrar grupo
            </button>
          }
        />
      )}
      <Filtros
        empresa={!agrupacion}
        error={solicitudes.error}
        conservar={[
          "por",
          "empresa_id",
          "grupo",
          "nombre_grupo",
          "pagina_grupos",
          "atencion",
        ]}
      >
        {!atencion && (
          <>
            <label htmlFor="estado">
              Estado
              <select
                id="estado"
                name="estado"
                defaultValue={params.get("estado") ?? ""}
              >
                <option value="">Todos los estados</option>
                {Object.entries(estadosSolicitud).map(([valor, texto]) => (
                  <option key={valor} value={valor}>
                    {texto}
                  </option>
                ))}
              </select>
            </label>
            <label htmlFor="prioridad">
              Prioridad
              <select
                id="prioridad"
                name="prioridad"
                defaultValue={params.get("prioridad") ?? ""}
              >
                <option value="">Todas</option>
                <option value="NORMAL">Normal</option>
                <option value="PRIORITY">Prioritaria</option>
              </select>
            </label>
          </>
        )}
      </Filtros>
      <Panel
        titulo={
          atencion?.nombre ??
          (agrupacion ? "Solicitudes del grupo" : "Solicitudes recientes")
        }
        extra={!agrupacion && <ActualizarSolicitudes consulta={solicitudes} />}
      >
        <TablaRemota
          consulta={solicitudes}
          tituloVacio="Sin solicitudes para estos filtros"
        >
          {(items) => (
            <div
              className="tabla-adaptable"
              role="region"
              aria-label="Tabla de solicitudes"
            >
              <table role="table">
                <thead role="rowgroup">
                  <tr role="row">
                    <th
                      className="solicitudes-columna-numero"
                      role="columnheader"
                      scope="col"
                    >
                      Solicitud
                    </th>
                    <th
                      className="solicitudes-columna-fecha"
                      role="columnheader"
                      scope="col"
                      aria-sort="descending"
                    >
                      Creada (Honduras)
                    </th>
                    <th
                      className="solicitudes-columna-autor"
                      role="columnheader"
                      scope="col"
                    >
                      Creada por
                    </th>
                    <th role="columnheader" scope="col">
                      Recorrido
                    </th>
                    <th
                      className="solicitudes-columna-carga"
                      role="columnheader"
                      scope="col"
                    >
                      Carga
                    </th>
                    <th
                      className="solicitudes-columna-estado"
                      role="columnheader"
                      scope="col"
                    >
                      Estado
                    </th>
                    <th
                      className="solicitudes-columna-detalle"
                      role="columnheader"
                      scope="col"
                    >
                      Consulta
                    </th>
                  </tr>
                </thead>
                <tbody role="rowgroup">
                  {items.map((s) => (
                    <tr key={s.id} role="row" className="fila-resumen">
                      <td role="cell" className="celda-ancha">
                        <strong>{s.numero}</strong>
                        <small>{s.sucursal?.nombre ?? "Sin sucursal"}</small>
                      </td>
                      <td role="cell">
                        <span className="tarjeta-etiqueta" aria-hidden="true">
                          Creada (Honduras)
                        </span>
                        <time dateTime={s.creado_en}>
                          {fechaHora(s.creado_en, zonaHonduras)}
                        </time>
                      </td>
                      <td role="cell">
                        <span className="tarjeta-etiqueta" aria-hidden="true">
                          Creada por
                        </span>
                        {s.solicitante.nombres} {s.solicitante.apellidos}
                      </td>
                      <td role="cell" className="celda-ancha">
                        <span className="tarjeta-etiqueta" aria-hidden="true">
                          Origen
                        </span>
                        <span>{s.origen.nombre}</span>
                        <small>
                          Destino:{" "}
                          {s.destino?.nombre ??
                            s.destino_especial ??
                            "Sin declarar"}
                        </small>
                      </td>
                      <td role="cell" className="celda-ancha">
                        <dl className="solicitudes-carga">
                          <div>
                            <dt>Órdenes</dt>
                            <dd
                              className={
                                s.cantidad_ordenes == null ? "muted" : undefined
                              }
                            >
                              {numeroOrdenes(s.cantidad_ordenes)}
                            </dd>
                          </div>
                          <div>
                            <dt>Tubos</dt>
                            <dd
                              className={
                                s.cantidad_tubos == null ? "muted" : undefined
                              }
                            >
                              {cantidad(s.cantidad_tubos)}
                            </dd>
                          </div>
                          <div>
                            <dt>Frascos</dt>
                            <dd
                              className={
                                s.cantidad_frascos == null ? "muted" : undefined
                              }
                            >
                              {cantidad(s.cantidad_frascos)}
                            </dd>
                          </div>
                        </dl>
                      </td>
                      <td role="cell">
                        <Etiqueta
                          tono={
                            s.estado === "DELIVERED"
                              ? "verde"
                              : s.prioridad === "PRIORITY"
                                ? "ambar"
                                : ""
                          }
                        >
                          {estadosSolicitud[s.estado] ?? s.estado}
                        </Etiqueta>
                      </td>
                      <td role="cell" className="solicitudes-detalle">
                        <Link
                          className="boton secundario"
                          to={`/solicitudes/${s.id}`}
                          state={{ volver: params.toString() }}
                        >
                          Ver detalle
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </TablaRemota>
      </Panel>
    </div>
  );
}
export function DetalleSolicitud() {
  const ubicacion = useLocation();
  const [mensaje, setMensaje] = useState(
    typeof ubicacion.state?.mensaje === "string" ? ubicacion.state.mensaje : "",
  );
  const volver =
    typeof ubicacion.state?.volver === "string"
      ? `?${ubicacion.state.volver}`
      : "";
  const { id = "" } = useParams();
  const { perfil } = useAuth();
  const rutaRegreso = perfil ? rutaSolicitudes(perfil) : "/";
  const ruta = `/api/v1/solicitudes/${encodeURIComponent(id)}/`;
  const { datos, error, cargando, recargar } = useConsulta(
    async (signal) =>
      parsear(detalleSolicitudSchema, await api.solicitar(ruta, { signal })),
    ruta,
  );
  return (
    <>
      <Link className="enlace-volver" to={`${rutaRegreso}${volver}`}>
        <ArrowLeft size={17} aria-hidden="true" />
        Volver a solicitudes
      </Link>
      <Cabecera
        titulo={datos?.numero ?? "Detalle de solicitud"}
        texto="Trazabilidad del traslado y sus evidencias."
        recargar={recargar}
        cargando={cargando}
        accion={
          datos &&
          !error &&
          perfil?.permisos.includes("solicitud.crear") && (
            <Link
              className="boton secundario"
              to={`/solicitudes/nueva?desde=${encodeURIComponent(datos.id)}`}
              state={
                ubicacion.state?.volver
                  ? { volver: ubicacion.state.volver }
                  : undefined
              }
            >
              Crear otra con este recorrido
            </Link>
          )
        }
      />
      {cargando ? (
        <Cargando />
      ) : error ? (
        <ErrorVista error={error} reintentar={recargar} />
      ) : (
        datos && (
          <>
            {mensaje && <Exito>{mensaje}</Exito>}
            <OperacionesSolicitud
              solicitud={datos}
              actualizada={() => {
                setMensaje("Solicitud actualizada por el servidor.");
                recargar();
              }}
            />
            <Panel
              titulo="Información de la solicitud"
              extra={
                <Etiqueta>
                  {estadosSolicitud[datos.estado] ?? datos.estado}
                </Etiqueta>
              }
            >
              <dl className="datos-detalle">
                <div>
                  <dt>Creada por</dt>
                  <dd>
                    {datos.solicitante.nombres} {datos.solicitante.apellidos}
                  </dd>
                </div>
                <div>
                  <dt>Sucursal</dt>
                  <dd>{datos.sucursal?.nombre ?? "Sin sucursal"}</dd>
                </div>
                <div>
                  <dt>Modalidad</dt>
                  <dd>
                    {modalidadesSolicitud[datos.modalidad] ?? datos.modalidad}
                  </dd>
                </div>
                <div>
                  <dt>Número de órdenes</dt>
                  <dd>{numeroOrdenes(datos.cantidad_ordenes)}</dd>
                </div>
                <div>
                  <dt>Cantidad de tubos</dt>
                  <dd>{cantidad(datos.cantidad_tubos)}</dd>
                </div>
                <div>
                  <dt>Cantidad de frascos</dt>
                  <dd>{cantidad(datos.cantidad_frascos)}</dd>
                </div>
                <div>
                  <dt>Tipo de servicio</dt>
                  <dd>{datos.tipo_servicio.nombre}</dd>
                </div>
                <div>
                  <dt>Origen</dt>
                  <dd>
                    {datos.origen.nombre}
                    <small>{datos.origen.direccion}</small>
                  </dd>
                </div>
                <div>
                  <dt>Destino</dt>
                  <dd>
                    {datos.destino?.nombre ??
                      datos.destino_especial ??
                      "Sin declarar"}
                    <small>{datos.destino?.direccion}</small>
                  </dd>
                </div>
                <div>
                  <dt>Fecha de creación (Honduras)</dt>
                  <dd>
                    <time dateTime={datos.creado_en}>
                      {fechaHora(datos.creado_en, zonaHonduras)}
                    </time>
                  </dd>
                </div>
                <div>
                  <dt>Notas</dt>
                  <dd>{datos.notas ?? "Sin notas"}</dd>
                </div>
              </dl>
            </Panel>
            <Panel titulo="Artículos históricos" className="separacion-panel">
              <div
                className="tabla-scroll"
                role="region"
                aria-label="Tabla de artículos históricos"
                tabIndex={0}
              >
                <table>
                  <thead>
                    <tr>
                      <th>Artículo</th>
                      <th>Cantidad descriptiva</th>
                      <th>Condición de transporte</th>
                    </tr>
                  </thead>
                  <tbody>
                    {datos.articulos_historicos.map((a) => (
                      <tr key={a.id}>
                        <td>
                          {a.tipo_articulo}
                          <small>{a.descripcion}</small>
                          <small>{a.codigo_referencia}</small>
                          <small>{a.notas}</small>
                        </td>
                        <td>{a.cantidad}</td>
                        <td>{a.condicion_transporte ?? "Sin declarar"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {datos.articulos_historicos.length === 0 && (
                  <p className="panel-nota">Sin artículos históricos.</p>
                )}
              </div>
              <p className="panel-nota">
                Contenido histórico de solo lectura. No determina los conteos
                actuales de tubos o frascos.
              </p>
            </Panel>
            {perfil?.permisos.includes("evidencia.ver") && (
              <EvidenciasSolicitud solicitudId={id} />
            )}
            <HistorialSolicitud eventos={datos.eventos} zona={zonaHonduras} />
          </>
        )
      )}
    </>
  );
}
