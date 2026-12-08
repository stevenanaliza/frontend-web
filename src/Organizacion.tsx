import { cantidad } from "./carga";
import { Fragment, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "./auth";
import {
  Cabecera,
  Campo,
  TablaRemota,
  usePaginaRemota,
  uuidPattern,
} from "./admin-comunes";
import {
  altaUbicacionConSucursalSchema,
  empresaDetalleSchema,
  catalogoSchema,
  ubicacionGestionSchema,
  type UbicacionGestion,
} from "./contratos-gestion";
import { api, ApiError, parsear } from "./api";
import {
  Cargando,
  ErrorCampo,
  ErrorVista,
  Etiqueta,
  Panel,
  Vacio,
  useConsulta,
} from "./componentes";
import { EmpresaCampo, Exito, Formulario, useOperacion } from "./formularios";
import { ListaSucursales } from "./Sucursales";
import { EmpresaDetalle } from "./EmpresaDetalle";
import { HorarioAtencion, leerHorarioAtencion } from "./HorarioAtencion";
import {
  empresaDeConsulta,
  permisosAltaSucursal,
  puedeElegirEmpresa,
  tieneTodos,
} from "./permisos";

export function Empresas() {
  const { perfil } = useAuth();
  const [params] = useSearchParams();
  if (!puedeElegirEmpresa(perfil)) {
    return perfil?.empresa?.id ? (
      <EmpresaDetalle key={perfil.empresa.id} id={perfil.empresa.id} />
    ) : (
      <Vacio
        titulo="Sin empresa asignada"
        texto="Tu cuenta necesita una empresa asociada para consultar este módulo."
      />
    );
  }
  const seleccionada = params.get("empresa_id");
  if (seleccionada) {
    const anteriores = new URLSearchParams(params);
    anteriores.delete("empresa_id");
    return (
      <EmpresaDetalle
        key={seleccionada}
        id={seleccionada}
        volver={`/empresas${anteriores.size ? `?${anteriores}` : ""}`}
      />
    );
  }
  return <DirectorioEmpresas />;
}

function DirectorioEmpresas() {
  const [params] = useSearchParams();
  const listado = usePaginaRemota(
    "/api/v1/organizaciones/empresas/",
    empresaDetalleSchema,
  );
  function enlaceEmpresa(id: string) {
    const siguiente = new URLSearchParams(params);
    siguiente.set("empresa_id", id);
    return `/empresas?${siguiente}`;
  }
  return (
    <>
      <Cabecera
        titulo="Empresas"
        texto="Organizaciones autorizadas, sus datos de contacto y accesos a su administración."
        recargar={listado.recargar}
        cargando={listado.cargando}
      />
      <Panel titulo="Empresas de tu alcance">
        <TablaRemota consulta={listado} tituloVacio="Sin empresas visibles">
          {(items) => (
            <div
              className="tabla-scroll"
              role="region"
              aria-label="Empresas"
              tabIndex={0}
            >
              <table>
                <thead>
                  <tr>
                    <th>Empresa</th>
                    <th>País</th>
                    <th>Contacto</th>
                    <th>Estado</th>
                    <th>Límites por motorista</th>
                    <th>Administración</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((e) => (
                    <tr key={e.id}>
                      <td>
                        <strong>{e.nombre}</strong>
                        <small>
                          {e.razon_social ?? "Sin razón social registrada"}
                        </small>
                        <small>
                          {e.identificacion_fiscal ??
                            "Sin identificación fiscal"}
                        </small>
                      </td>
                      <td>{e.pais.nombre}</td>
                      <td>
                        {e.telefono ?? "Sin teléfono"}
                        <small>{e.correo ?? "Sin correo"}</small>
                      </td>
                      <td>
                        <Etiqueta tono={e.estado === "ACTIVO" ? "verde" : ""}>
                          {e.estado === "ACTIVO" ? "Activa" : e.estado}
                        </Etiqueta>
                      </td>
                      <td>
                        {e.limites_motoristas ? (
                          <>
                            <strong>
                              {e.limites_motoristas.limite_tubos} tubos
                            </strong>
                            <small>
                              {cantidad(e.limites_motoristas.limite_frascos)}{" "}
                              frascos
                            </small>
                            <small>
                              {e.limites_motoristas.limite_solicitudes}{" "}
                              solicitudes activas
                            </small>
                            <small>
                              {e.limites_motoristas.alcance === "RED"
                                ? "Configuración general de red"
                                : "Configuración de empresa"}
                            </small>
                          </>
                        ) : (
                          "Sin configuración informada"
                        )}
                      </td>
                      <td>
                        <Link
                          className="boton secundario"
                          to={enlaceEmpresa(e.id)}
                          aria-label={`Ver resumen de ${e.nombre}`}
                        >
                          Ver resumen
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
    </>
  );
}

export function Ubicaciones() {
  const { perfil } = useAuth();
  const [params, setParams] = useSearchParams();
  const empresa = empresaDeConsulta(perfil, params.get("empresa_id"));
  const puedeVerUbicaciones =
    perfil?.permisos.includes("ubicacion.ver") === true;
  const puedeVerSucursales = perfil?.permisos.includes("sucursal.ver") === true;
  const puedeCrearUbicacion =
    puedeVerUbicaciones &&
    perfil?.permisos.includes("ubicacion.crear") === true;
  const altaAbierta = params.get("crear") === "1" && puedeCrearUbicacion;
  function cambiarAlta(abrir: boolean) {
    const siguiente = new URLSearchParams(params);
    siguiente.delete("crear");
    siguiente.delete("vincular");
    siguiente.delete("tipo");
    if (abrir) siguiente.set("crear", "1");
    if (siguiente.toString() === params.toString()) return;
    setParams(siguiente, { replace: true });
  }
  return (
    <>
      <Cabecera
        titulo="Ubicaciones y sucursales"
        texto="Registra sedes y direcciones y gestiona su uso como origen o destino."
        accion={
          empresa &&
          puedeCrearUbicacion && (
            <button
              className="boton primario"
              aria-expanded={altaAbierta}
              onClick={() => cambiarAlta(!altaAbierta)}
            >
              Crear ubicación
            </button>
          )
        }
      />
      <EmpresaCampo
        valor={empresa}
        cambiar={(id) => {
          const siguiente = new URLSearchParams(params);
          siguiente.set("empresa_id", id);
          siguiente.delete("pagina");
          siguiente.delete("pagina_sucursales");
          setParams(siguiente, { replace: true });
        }}
      />
      {empresa && (
        <GestionSedes
          key={empresa}
          empresa={empresa}
          altaAbierta={altaAbierta}
          iniciarComoSucursal={params.get("tipo") === "SUCURSAL"}
          puedeVerUbicaciones={puedeVerUbicaciones}
          puedeVerSucursales={puedeVerSucursales}
          cerrar={() => cambiarAlta(false)}
        />
      )}
    </>
  );
}
function GestionSedes({
  empresa,
  altaAbierta,
  iniciarComoSucursal,
  puedeVerUbicaciones,
  puedeVerSucursales,
  cerrar,
}: {
  empresa: string;
  altaAbierta: boolean;
  iniciarComoSucursal: boolean;
  puedeVerUbicaciones: boolean;
  puedeVerSucursales: boolean;
  cerrar: () => void;
}) {
  const [mensaje, setMensaje] = useState("");
  const [revision, setRevision] = useState(0);
  function guardada(texto: string) {
    cerrar();
    setMensaje(texto);
    setRevision((anterior) => anterior + 1);
  }
  return (
    <>
      {mensaje && <Exito>{mensaje}</Exito>}
      {altaAbierta && (
        <NuevaUbicacion
          key={String(iniciarComoSucursal)}
          empresa={empresa}
          iniciarComoSucursal={iniciarComoSucursal}
          cerrar={cerrar}
          guardada={guardada}
        />
      )}
      {puedeVerUbicaciones && (
        <DirectorioUbicaciones
          key={revision}
          empresa={empresa}
          cerrarAlta={cerrar}
          altaAbierta={altaAbierta}
        />
      )}
      {!puedeVerUbicaciones && puedeVerSucursales && (
        <ListaSucursales empresa={empresa} />
      )}
    </>
  );
}
const categoriasUbicacion = [
  { codigo: "", nombre: "Todas" },
  { codigo: "SUCURSAL", nombre: "Sucursales" },
  { codigo: "EMPRESA_TRANSPORTE", nombre: "Empresas de transporte" },
  { codigo: "CLINICA_REFERENCIA", nombre: "Clínicas de referencia" },
];

function DirectorioUbicaciones({
  empresa,
  cerrarAlta,
  altaAbierta,
}: {
  empresa: string;
  cerrarAlta: () => void;
  altaAbierta: boolean;
}) {
  const { perfil } = useAuth();
  const [params, setParams] = useSearchParams();
  const [seleccion, setSeleccion] = useState<UbicacionGestion | null>(null);
  const [mensaje, setMensaje] = useState("");
  const categoria =
    categoriasUbicacion.find((c) => c.codigo === params.get("categoria")) ??
    categoriasUbicacion[0];
  const prefijoPagina =
    categoria.codigo === "SUCURSAL" &&
    !params.has("pagina") &&
    params.has("pagina_sucursales")
      ? "sucursales"
      : "";
  const esquema = categoria.codigo
    ? ubicacionGestionSchema.refine(
        (u) => u.ubicacion.tipo_ubicacion.codigo === categoria.codigo,
        { path: ["ubicacion", "tipo_ubicacion", "codigo"] },
      )
    : ubicacionGestionSchema;
  const remoto = usePaginaRemota(
    "/api/v1/ubicaciones/",
    esquema,
    { empresa_id: empresa, tipo_codigo: categoria.codigo },
    prefijoPagina,
  );
  const listado = {
    ...remoto,
    cambiar(nueva: number) {
      setSeleccion(null);
      remoto.cambiar(nueva);
    },
  };
  function elegirCategoria(codigo: string) {
    if (codigo === categoria.codigo) return;
    const siguiente = new URLSearchParams(params);
    if (codigo) siguiente.set("categoria", codigo);
    else siguiente.delete("categoria");
    siguiente.delete("pagina");
    siguiente.delete("pagina_sucursales");
    setSeleccion(null);
    setParams(siguiente);
  }
  function guardada(texto: string) {
    setSeleccion(null);
    setMensaje(texto);
    listado.recargar();
  }
  return (
    <>
      {mensaje && <Exito>{mensaje}</Exito>}
      <Panel
        titulo="Directorio de ubicaciones"
        extra={
          <button
            className="boton secundario"
            disabled={listado.cargando}
            onClick={listado.recargar}
          >
            Actualizar
          </button>
        }
      >
        <div
          className="ubicaciones-categorias"
          role="group"
          aria-label="Categorías de ubicaciones"
        >
          {categoriasUbicacion.map((c) => (
            <button
              key={c.codigo}
              type="button"
              className="boton"
              aria-pressed={c.codigo === categoria.codigo}
              onClick={() => elegirCategoria(c.codigo)}
            >
              {c.nombre}
            </button>
          ))}
        </div>
        <TablaRemota
          consulta={listado}
          tituloVacio={
            categoria.codigo
              ? "Sin ubicaciones registradas en esta categoría"
              : "Sin ubicaciones registradas en esta empresa"
          }
        >
          {(items) => (
            <div
              className="tabla-scroll"
              role="region"
              aria-label="Ubicaciones"
              tabIndex={0}
            >
              <table>
                <thead>
                  <tr>
                    <th>Ubicación</th>
                    <th>Dirección</th>
                    <th>Uso autorizado</th>
                    <th>Estado</th>
                    <th>Gestión</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((u) => {
                    const abierta = !altaAbierta && seleccion?.id === u.id;
                    const panelId = `gestion-${u.id}`;
                    return (
                      <Fragment key={u.id}>
                        <tr>
                          <td>
                            <strong>{u.ubicacion.nombre}</strong>
                            <small>{u.ubicacion.tipo_ubicacion.nombre}</small>
                          </td>
                          <td className="celda-texto">
                            {u.ubicacion.direccion}
                            <small>
                              {[
                                u.ubicacion.ciudad,
                                u.ubicacion.departamento,
                                u.ubicacion.pais.nombre,
                              ]
                                .filter(Boolean)
                                .join(", ")}
                            </small>
                            <small>
                              {u.ubicacion.nombre_contacto ?? "Sin contacto"} ·{" "}
                              {u.ubicacion.telefono ?? "Sin teléfono"}
                            </small>
                          </td>
                          <td>
                            {[
                              u.permite_origen && "Origen",
                              u.permite_destino && "Destino",
                            ]
                              .filter(Boolean)
                              .join(" y ") || "Sin uso habilitado"}
                          </td>
                          <td>
                            <Etiqueta
                              tono={u.estado === "APROBADO" ? "verde" : ""}
                            >
                              {(
                                {
                                  APROBADO: "Aprobada",
                                  PENDIENTE: "Pendiente",
                                  RECHAZADO: "Rechazada",
                                  INACTIVO: "Inactiva",
                                } as Record<string, string>
                              )[u.estado] ?? u.estado}
                            </Etiqueta>
                            <small>
                              {u.ubicacion.estado === "ACTIVO"
                                ? "Ubicación activa"
                                : "Ubicación inactiva"}
                            </small>
                          </td>
                          <td>
                            {perfil?.permisos.includes("ubicacion.aprobar") ? (
                              <button
                                className="boton secundario"
                                aria-expanded={abierta}
                                aria-controls={panelId}
                                onClick={() => {
                                  setSeleccion(abierta ? null : u);
                                  cerrarAlta();
                                }}
                              >
                                {abierta
                                  ? "Cerrar gestión"
                                  : "Gestionar ubicación"}
                              </button>
                            ) : (
                              "Solo consulta"
                            )}
                          </td>
                        </tr>
                        {abierta && (
                          <tr className="fila-gestion-ubicacion">
                            <td colSpan={5} id={panelId}>
                              <div className="gestion-ubicacion-paneles">
                                <EditarUbicacion
                                  ubicacion={u}
                                  cerrar={() => setSeleccion(null)}
                                  guardada={() =>
                                    guardada("Datos de ubicación actualizados.")
                                  }
                                />
                                <AutorizarUbicacion
                                  ubicacion={u}
                                  cerrar={() => setSeleccion(null)}
                                  guardada={() =>
                                    guardada(
                                      "Autorización de ubicación actualizada.",
                                    )
                                  }
                                />
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </TablaRemota>
      </Panel>
    </>
  );
}
function UsosUbicacion({
  error,
  origen = true,
  destino = true,
}: {
  error: unknown;
  origen?: boolean;
  destino?: boolean;
}) {
  return (
    <div className="form-grid">
      <label className="confirmacion">
        <input type="checkbox" name="permite_origen" defaultChecked={origen} />
        Permitir como origen
        <ErrorCampo campo="permite_origen" error={error} />
      </label>
      <label className="confirmacion">
        <input
          type="checkbox"
          name="permite_destino"
          defaultChecked={destino}
        />
        Permitir como destino
        <ErrorCampo campo="permite_destino" error={error} />
      </label>
    </div>
  );
}
function NuevaUbicacion({
  empresa,
  iniciarComoSucursal,
  cerrar,
  guardada,
}: {
  empresa: string;
  iniciarComoSucursal: boolean;
  cerrar: () => void;
  guardada: (mensaje: string) => void;
}) {
  const { perfil } = useAuth();
  const operacion = useOperacion();
  const [tipoElegido, setTipoElegido] = useState<string | null>(null);
  const puedeCrearSucursal = perfil && tieneTodos(perfil, permisosAltaSucursal);
  const tipos = useConsulta(
    async (signal) =>
      parsear(
        catalogoSchema,
        await api.solicitar("/api/v1/ubicaciones/tipos/", { signal }),
      ),
    "tipos-ubicacion",
  );
  const catalogoTipos = tipos.datos?.resultados;
  const tipoSucursal = catalogoTipos?.find(
    (tipo) => tipo.codigo === "SUCURSAL",
  );
  const tipoId =
    tipoElegido ??
    (iniciarComoSucursal && puedeCrearSucursal ? (tipoSucursal?.id ?? "") : "");
  const esSucursal = Boolean(tipoSucursal && tipoId === tipoSucursal.id);
  const paisEmpresa = useConsulta(
    async (signal) =>
      perfil?.permisos.includes("empresa.ver")
        ? parsear(
            empresaDetalleSchema,
            await api.solicitar(
              `/api/v1/organizaciones/empresas/${encodeURIComponent(empresa)}/`,
              { signal },
            ),
          )
        : null,
    empresa,
  );
  return (
    <Formulario
      titulo="Registrar ubicación"
      operacion={operacion}
      cancelar={cerrar}
      textoGuardar={
        esSucursal ? "Crear sucursal y ubicación" : "Registrar ubicación"
      }
      camposIds={{ sucursal: "alta-datos-sucursal" }}
      aviso={
        <p className="ayuda-form">
          Introduce la dirección y sus coordenadas. El departamento permite
          encontrar destinos compatibles. La aprobación depende de tus permisos.
        </p>
      }
      enviar={async (datos) => {
        const pais =
          paisEmpresa.datos?.pais.id ?? String(datos.get("pais_id") ?? "");
        if (!pais)
          throw new ApiError(400, {
            pais_id: ["Indica el país de la ubicación."],
          });
        const tipo = catalogoTipos?.find(
          (t) => t.id === datos.get("tipo_ubicacion_id"),
        );
        if (!tipo || (tipo.codigo === "SUCURSAL" && !puedeCrearSucursal))
          throw new ApiError(400, {
            tipo_ubicacion_id: ["Selecciona un tipo disponible."],
          });
        if (!datos.has("permite_origen") && !datos.has("permite_destino"))
          throw new ApiError(400, {
            permite_origen: ["Habilita al menos origen o destino."],
          });
        const respuesta = await api.solicitar("/api/v1/ubicaciones/", {
          method: "POST",
          body: JSON.stringify({
            empresa_id: empresa,
            pais_id: pais,
            tipo_ubicacion_id: tipo.id,
            origen: "REGISTRADA_USUARIO",
            ...Object.fromEntries(
              [
                "nombre",
                "direccion",
                "latitud",
                "longitud",
                "departamento",
                "municipio",
                "ciudad",
                "colonia",
                "telefono",
                "nombre_contacto",
                "instrucciones",
              ].map((c) => [c, String(datos.get(c) ?? "").trim() || null]),
            ),
            permite_origen: datos.has("permite_origen"),
            permite_destino: datos.has("permite_destino"),
            ...(tipo.codigo === "SUCURSAL"
              ? {
                  sucursal: {
                    codigo:
                      String(datos.get("sucursal.codigo") ?? "").trim() ||
                      undefined,
                    correo:
                      String(datos.get("sucursal.correo") ?? "").trim() ||
                      undefined,
                  },
                }
              : {}),
          }),
        });
        if (tipo.codigo === "SUCURSAL") {
          const { sucursal } = parsear(
            altaUbicacionConSucursalSchema,
            respuesta,
          );
          guardada(
            `Sucursal ${sucursal.nombre} creada con su ubicación.${sucursal.codigo ? ` Código ${sucursal.codigo}.` : ""}`,
          );
        } else {
          parsear(ubicacionGestionSchema, respuesta);
          guardada(
            "Ubicación registrada. Su estado de autorización figura en el directorio.",
          );
        }
      }}
    >
      {tipos.cargando && <Cargando texto="Consultando tipos de ubicación…" />}
      {tipos.error != null && (
        <ErrorVista error={tipos.error} reintentar={tipos.recargar} />
      )}
      {paisEmpresa.cargando ? (
        <Cargando texto="Consultando país de la empresa…" />
      ) : paisEmpresa.datos ? (
        <p className="contexto-form">
          <strong>País:</strong> {paisEmpresa.datos.pais.nombre}
        </p>
      ) : (
        <>
          <Campo
            nombre="pais_id"
            etiqueta="ID del país autorizado"
            required
            error={operacion.error}
          />
          {paisEmpresa.error != null && (
            <ErrorVista
              error={paisEmpresa.error}
              reintentar={paisEmpresa.recargar}
            />
          )}
        </>
      )}
      <div className="form-grid">
        <Campo
          nombre="nombre"
          etiqueta="Nombre de ubicación"
          maxLength={200}
          required
          error={operacion.error}
        />
        <label className="campo-form" htmlFor="tipo_ubicacion_id">
          Tipo de ubicación
          <select
            id="tipo_ubicacion_id"
            name="tipo_ubicacion_id"
            value={tipoId}
            onChange={(evento) => setTipoElegido(evento.target.value)}
            required
            aria-describedby="tipo_ubicacion_id-error"
          >
            <option value="">Selecciona un tipo</option>
            {catalogoTipos?.map((t) => (
              <option
                key={t.id}
                value={t.id}
                disabled={t.codigo === "SUCURSAL" && !puedeCrearSucursal}
              >
                {t.nombre}
              </option>
            ))}
          </select>
          <ErrorCampo campo="tipo_ubicacion_id" error={operacion.error} />
        </label>
        <Campo
          nombre="direccion"
          etiqueta="Dirección"
          required
          error={operacion.error}
        />
        <Campo
          nombre="departamento"
          etiqueta="Departamento"
          maxLength={150}
          error={operacion.error}
        />
        <Campo
          nombre="municipio"
          etiqueta="Municipio"
          maxLength={150}
          error={operacion.error}
        />
        <Campo
          nombre="ciudad"
          etiqueta="Ciudad"
          maxLength={150}
          error={operacion.error}
        />
        <Campo
          nombre="colonia"
          etiqueta="Colonia"
          maxLength={150}
          error={operacion.error}
        />
        <Campo
          nombre="latitud"
          etiqueta="Latitud"
          type="number"
          step="0.000001"
          min={-90}
          max={90}
          required
          error={operacion.error}
        />
        <Campo
          nombre="longitud"
          etiqueta="Longitud"
          type="number"
          step="0.000001"
          min={-180}
          max={180}
          required
          error={operacion.error}
        />
        <Campo
          nombre="telefono"
          etiqueta="Teléfono de contacto"
          type="tel"
          maxLength={32}
          error={operacion.error}
        />
        <Campo
          nombre="nombre_contacto"
          etiqueta="Nombre de contacto"
          maxLength={200}
          error={operacion.error}
        />
        <Campo
          nombre="instrucciones"
          etiqueta="Instrucciones de acceso"
          error={operacion.error}
        />
      </div>
      {esSucursal && (
        <section
          className="bloque-form"
          id="alta-datos-sucursal"
          aria-labelledby="alta-sucursal-titulo"
          tabIndex={-1}
        >
          <h3 id="alta-sucursal-titulo">Datos de la sucursal</h3>
          <p className="ayuda-form">
            La sucursal usará el nombre y el teléfono de la ubicación.
          </p>
          <ErrorCampo campo="sucursal" error={operacion.error} />
          <div className="form-grid">
            <Campo
              nombre="sucursal.codigo"
              etiqueta="Código de sucursal (opcional)"
              maxLength={64}
              error={operacion.error}
            />
            <Campo
              nombre="sucursal.correo"
              etiqueta="Correo de sucursal (opcional)"
              type="email"
              maxLength={254}
              error={operacion.error}
            />
          </div>
        </section>
      )}
      <UsosUbicacion error={operacion.error} />
    </Formulario>
  );
}
function AutorizarUbicacion({
  ubicacion: u,
  cerrar,
  guardada,
}: {
  ubicacion: UbicacionGestion;
  cerrar: () => void;
  guardada: () => void;
}) {
  const operacion = useOperacion();
  return (
    <Formulario
      titulo={`Autorización para ${u.ubicacion.nombre}`}
      operacion={operacion}
      cancelar={cerrar}
      textoGuardar="Guardar autorización"
      aviso={
        <p className="ayuda-form">
          Esta autorización solo afecta a la empresa seleccionada. Los datos de
          dirección se guardan por separado.
        </p>
      }
      enviar={async (datos) => {
        if (
          datos.get("estado") === "APROBADO" &&
          !datos.has("permite_origen") &&
          !datos.has("permite_destino")
        )
          throw new ApiError(400, {
            permite_origen: [
              "Una ubicación aprobada debe permitir origen o destino.",
            ],
          });
        parsear(
          ubicacionGestionSchema,
          await api.solicitar(
            `/api/v1/ubicaciones/${encodeURIComponent(u.ubicacion.id)}/autorizacion-empresa/${encodeURIComponent(u.empresa_id)}/`,
            {
              method: "PATCH",
              body: JSON.stringify({
                estado: datos.get("estado"),
                permite_origen: datos.has("permite_origen"),
                permite_destino: datos.has("permite_destino"),
              }),
            },
          ),
        );
        guardada();
      }}
    >
      <label className="campo-form" htmlFor="estado">
        Estado de autorización
        <select
          id="estado"
          name="estado"
          defaultValue={u.estado}
          aria-describedby="estado-error"
        >
          <option value="APROBADO">Aprobada</option>
          <option value="PENDIENTE">Pendiente</option>
          <option value="RECHAZADO">Rechazada</option>
          <option value="INACTIVO">Inactiva</option>
        </select>
        <ErrorCampo campo="estado" error={operacion.error} />
      </label>
      <UsosUbicacion
        error={operacion.error}
        origen={u.permite_origen}
        destino={u.permite_destino}
      />
    </Formulario>
  );
}

function EditarUbicacion({
  ubicacion: u,
  cerrar,
  guardada,
}: {
  ubicacion: UbicacionGestion;
  cerrar: () => void;
  guardada: () => void;
}) {
  const { perfil } = useAuth();
  const operacion = useOperacion();
  const tipos = useConsulta(
    async (signal) =>
      parsear(
        catalogoSchema,
        await api.solicitar("/api/v1/ubicaciones/tipos/", { signal }),
      ),
    "tipos-ubicacion-edicion",
  );
  const ids = `editar-${u.ubicacion.id}`;
  const editaPais = puedeElegirEmpresa(perfil);

  return (
    <Formulario
      titulo={`Datos de ${u.ubicacion.nombre}`}
      operacion={operacion}
      cancelar={cerrar}
      textoGuardar="Guardar datos"
      camposIds={{ horario_atencion: `${ids}-horario` }}
      aviso={
        <p className="ayuda-form">
          Actualiza únicamente la información que necesite corrección. La
          autorización como origen o destino se administra en el bloque
          contiguo.
        </p>
      }
      enviar={async (datos) => {
        const cambios: Record<string, unknown> = { empresa_id: u.empresa_id };
        const agregarTexto = (
          campo: keyof typeof u.ubicacion,
          aceptaNulo = false,
        ) => {
          const valor = String(datos.get(campo) ?? "").trim();
          const siguiente = aceptaNulo && !valor ? null : valor;
          const actual = u.ubicacion[campo] ?? null;
          if (siguiente !== actual) cambios[campo] = siguiente;
        };

        agregarTexto("nombre");
        agregarTexto("direccion");
        agregarTexto("latitud");
        agregarTexto("longitud");
        agregarTexto("departamento", true);
        agregarTexto("municipio", true);
        agregarTexto("ciudad", true);
        agregarTexto("colonia", true);
        agregarTexto("telefono", true);
        agregarTexto("nombre_contacto", true);
        agregarTexto("instrucciones", true);

        const tipo = String(datos.get("tipo_ubicacion_id") ?? "");
        if (tipo !== u.ubicacion.tipo_ubicacion.id)
          cambios.tipo_ubicacion_id = tipo;
        const pais = String(datos.get("pais_id") ?? u.ubicacion.pais.id);
        if (pais !== u.ubicacion.pais.id) cambios.pais_id = pais;

        const horario = leerHorarioAtencion(
          datos,
          u.ubicacion.horario_atencion,
        );
        if (horario !== undefined) cambios.horario_atencion = horario;

        if (Object.keys(cambios).length === 1)
          throw new ApiError(400, {
            detail: "No has realizado cambios en los datos de la ubicación.",
          });

        parsear(
          ubicacionGestionSchema,
          await api.solicitar(
            `/api/v1/ubicaciones/${encodeURIComponent(u.ubicacion.id)}/`,
            { method: "PATCH", body: JSON.stringify(cambios) },
          ),
        );
        guardada();
      }}
    >
      {tipos.cargando && <Cargando texto="Consultando tipos de ubicación…" />}
      {tipos.error != null && (
        <ErrorVista error={tipos.error} reintentar={tipos.recargar} />
      )}
      <div className="form-grid">
        <Campo
          nombre="nombre"
          id={`${ids}-nombre`}
          etiqueta="Nombre de ubicación"
          defaultValue={u.ubicacion.nombre}
          maxLength={200}
          required
          error={operacion.error}
        />
        <label className="campo-form" htmlFor={`${ids}-tipo`}>
          Tipo de ubicación
          <select
            id={`${ids}-tipo`}
            name="tipo_ubicacion_id"
            defaultValue={u.ubicacion.tipo_ubicacion.id}
            required
            aria-describedby={`${ids}-tipo-error`}
          >
            {!tipos.datos?.resultados.some(
              (tipo) => tipo.id === u.ubicacion.tipo_ubicacion.id,
            ) && (
              <option value={u.ubicacion.tipo_ubicacion.id}>
                {u.ubicacion.tipo_ubicacion.nombre}
              </option>
            )}
            {tipos.datos?.resultados.map((tipo) => (
              <option key={tipo.id} value={tipo.id}>
                {tipo.nombre}
              </option>
            ))}
          </select>
          <ErrorCampo
            campo="tipo_ubicacion_id"
            error={operacion.error}
            id={`${ids}-tipo-error`}
          />
        </label>
        {editaPais ? (
          <Campo
            nombre="pais_id"
            id={`${ids}-pais`}
            etiqueta="ID del país"
            defaultValue={u.ubicacion.pais.id}
            pattern={uuidPattern}
            required
            error={operacion.error}
          />
        ) : (
          <p className="contexto-form campo-contexto">
            <strong>País:</strong> {u.ubicacion.pais.nombre}
          </p>
        )}
        <Campo
          nombre="direccion"
          id={`${ids}-direccion`}
          etiqueta="Dirección"
          defaultValue={u.ubicacion.direccion}
          required
          error={operacion.error}
        />
        <Campo
          nombre="departamento"
          id={`${ids}-departamento`}
          etiqueta="Departamento"
          defaultValue={u.ubicacion.departamento ?? ""}
          maxLength={150}
          error={operacion.error}
        />
        <Campo
          nombre="municipio"
          id={`${ids}-municipio`}
          etiqueta="Municipio"
          defaultValue={u.ubicacion.municipio ?? ""}
          maxLength={150}
          error={operacion.error}
        />
        <Campo
          nombre="ciudad"
          id={`${ids}-ciudad`}
          etiqueta="Ciudad"
          defaultValue={u.ubicacion.ciudad ?? ""}
          maxLength={150}
          error={operacion.error}
        />
        <Campo
          nombre="colonia"
          id={`${ids}-colonia`}
          etiqueta="Colonia"
          defaultValue={u.ubicacion.colonia ?? ""}
          maxLength={150}
          error={operacion.error}
        />
        <Campo
          nombre="latitud"
          id={`${ids}-latitud`}
          etiqueta="Latitud"
          type="number"
          step="0.000001"
          min={-90}
          max={90}
          defaultValue={u.ubicacion.latitud ?? ""}
          required
          error={operacion.error}
        />
        <Campo
          nombre="longitud"
          id={`${ids}-longitud`}
          etiqueta="Longitud"
          type="number"
          step="0.000001"
          min={-180}
          max={180}
          defaultValue={u.ubicacion.longitud ?? ""}
          required
          error={operacion.error}
        />
        <Campo
          nombre="telefono"
          id={`${ids}-telefono`}
          etiqueta="Teléfono de contacto"
          type="tel"
          defaultValue={u.ubicacion.telefono ?? ""}
          maxLength={32}
          error={operacion.error}
        />
        <Campo
          nombre="nombre_contacto"
          id={`${ids}-contacto`}
          etiqueta="Nombre de contacto"
          defaultValue={u.ubicacion.nombre_contacto ?? ""}
          maxLength={200}
          error={operacion.error}
        />
        <Campo
          nombre="instrucciones"
          id={`${ids}-instrucciones`}
          etiqueta="Instrucciones de acceso"
          defaultValue={u.ubicacion.instrucciones ?? ""}
          error={operacion.error}
        />
      </div>
      <HorarioAtencion
        id={`${ids}-horario`}
        horario={u.ubicacion.horario_atencion}
        error={operacion.error}
      />
    </Formulario>
  );
}
