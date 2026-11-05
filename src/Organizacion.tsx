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
import { empresaDeConsulta, puedeElegirEmpresa } from "./permisos";

export function Empresas() {
  const { perfil } = useAuth();
  if (!puedeElegirEmpresa(perfil)) {
    return perfil?.empresa?.id ? (
      <EmpresaPropia id={perfil.empresa.id} />
    ) : (
      <Vacio
        titulo="Sin empresa asignada"
        texto="Tu cuenta necesita una empresa asociada para consultar este módulo."
      />
    );
  }
  return <DirectorioEmpresas />;
}

function EmpresaPropia({ id }: { id: string }) {
  const ruta = `/api/v1/organizaciones/empresas/${encodeURIComponent(id)}/`;
  const detalle = useConsulta(
    async (signal) =>
      parsear(empresaDetalleSchema, await api.solicitar(ruta, { signal })),
    ruta,
  );
  return (
    <>
      <Cabecera
        titulo="Mi empresa"
        texto="Información de la organización a la que pertenece tu cuenta."
        recargar={detalle.recargar}
        cargando={detalle.cargando}
      />
      {detalle.cargando ? (
        <Cargando />
      ) : detalle.error ? (
        <ErrorVista error={detalle.error} reintentar={detalle.recargar} />
      ) : detalle.datos ? (
        <Panel titulo={detalle.datos.nombre}>
          <p>{detalle.datos.razon_social ?? "Sin razón social registrada"}</p>
          <p>
            {detalle.datos.pais.nombre} ·{" "}
            {detalle.datos.estado === "ACTIVO"
              ? "Activa"
              : detalle.datos.estado}
          </p>
          <p>
            {detalle.datos.correo ?? "Sin correo"} ·{" "}
            {detalle.datos.telefono ?? "Sin teléfono"}
          </p>
          <div className="acciones">
            <Link className="boton secundario" to="/sucursales">
              Sucursales
            </Link>
            <Link className="boton secundario" to="/motoristas">
              Motoristas
            </Link>
            <Link className="boton secundario" to="/limites-motoristas">
              Límites de motoristas
            </Link>
          </div>
        </Panel>
      ) : null}
    </>
  );
}

function DirectorioEmpresas() {
  const { perfil } = useAuth();
  const listado = usePaginaRemota(
    "/api/v1/organizaciones/empresas/",
    empresaDetalleSchema,
  );
  return (
    <>
      <Cabecera
        titulo="Empresas"
        texto="Organizaciones autorizadas, sus datos de contacto y accesos a su administración."
        recargar={listado.recargar}
        cargando={listado.cargando}
      />
      <p className="aviso">
        El alta y la edición de los datos de empresa requieren la administración
        del servicio. Los límites de motoristas se configuran por separado según
        tus permisos.
      </p>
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
                        <div className="acciones">
                          <Link
                            className="boton secundario"
                            to={`/limites-motoristas?empresa_id=${encodeURIComponent(e.id)}`}
                          >
                            Límites de motoristas
                          </Link>
                          {[
                            ["sucursal.ver", "sucursales", "Sucursales"],
                            ["ubicacion.ver", "ubicaciones", "Ubicaciones"],
                            ["vehiculo.ver", "vehiculos", "Vehículos"],
                          ].map(
                            ([permiso, ruta, nombre]) =>
                              perfil?.permisos.includes(permiso) && (
                                <Link
                                  className="boton secundario"
                                  key={ruta}
                                  to={`/${ruta}?empresa_id=${encodeURIComponent(e.id)}`}
                                >
                                  {nombre}
                                </Link>
                              ),
                          )}
                        </div>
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
  const [nueva, setNueva] = useState(params.get("crear") === "1");
  return (
    <>
      <Cabecera
        titulo="Ubicaciones"
        texto="Registra direcciones y autoriza su uso como origen o destino para cada empresa."
        accion={
          empresa && perfil?.permisos.includes("ubicacion.crear") ? (
            <button
              className="boton primario"
              onClick={() => setNueva((v) => !v)}
            >
              Crear ubicación
            </button>
          ) : undefined
        }
      />
      <EmpresaCampo
        valor={empresa}
        cambiar={(id) => {
          setParams({ empresa_id: id });
          setNueva(false);
        }}
      />
      {empresa && (
        <GestionUbicaciones
          key={empresa}
          empresa={empresa}
          nueva={nueva && Boolean(perfil?.permisos.includes("ubicacion.crear"))}
          cerrar={() => setNueva(false)}
        />
      )}
    </>
  );
}
function GestionUbicaciones({
  empresa,
  nueva,
  cerrar,
}: {
  empresa: string;
  nueva: boolean;
  cerrar: () => void;
}) {
  const { perfil } = useAuth();
  const [seleccion, setSeleccion] = useState<UbicacionGestion | null>(null);
  const [mensaje, setMensaje] = useState("");
  const listado = usePaginaRemota(
    "/api/v1/ubicaciones/",
    ubicacionGestionSchema,
    { empresa_id: empresa },
  );
  function guardada(texto: string) {
    cerrar();
    setSeleccion(null);
    setMensaje(texto);
    listado.recargar();
  }
  return (
    <>
      {mensaje && <Exito>{mensaje}</Exito>}
      {nueva && (
        <NuevaUbicacion
          empresa={empresa}
          cerrar={cerrar}
          guardada={() =>
            guardada(
              "Ubicación registrada. Su estado de autorización figura en el directorio.",
            )
          }
        />
      )}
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
        <TablaRemota
          consulta={listado}
          tituloVacio="Sin ubicaciones registradas en esta empresa"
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
                    const abierta = seleccion?.id === u.id;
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
                                  cerrar();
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
  cerrar,
  guardada,
}: {
  empresa: string;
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
    "tipos-ubicacion",
  );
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
      textoGuardar="Registrar ubicación"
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
        if (
          !tipos.datos?.resultados.some(
            (t) => t.id === datos.get("tipo_ubicacion_id"),
          )
        )
          throw new ApiError(400, {
            tipo_ubicacion_id: ["Selecciona un tipo disponible."],
          });
        if (!datos.has("permite_origen") && !datos.has("permite_destino"))
          throw new ApiError(400, {
            permite_origen: ["Habilita al menos origen o destino."],
          });
        parsear(
          ubicacionGestionSchema,
          await api.solicitar("/api/v1/ubicaciones/", {
            method: "POST",
            body: JSON.stringify({
              empresa_id: empresa,
              pais_id: pais,
              tipo_ubicacion_id: datos.get("tipo_ubicacion_id"),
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
            }),
          }),
        );
        guardada();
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
            defaultValue=""
            required
            aria-describedby="tipo_ubicacion_id-error"
          >
            <option value="">Selecciona un tipo</option>
            {tipos.datos?.resultados.map((t) => (
              <option key={t.id} value={t.id}>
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

        const horarioTexto = String(datos.get("horario_atencion") ?? "").trim();
        let horario: Record<string, unknown> | null = null;
        if (horarioTexto) {
          try {
            const valor: unknown = JSON.parse(horarioTexto);
            if (!valor || typeof valor !== "object" || Array.isArray(valor))
              throw new Error();
            horario = valor as Record<string, unknown>;
          } catch {
            throw new ApiError(400, {
              horario_atencion: [
                'Escribe un objeto JSON válido, por ejemplo {"lunes":"08:00-17:00"}.',
              ],
            });
          }
        }
        if (
          JSON.stringify(horario) !==
          JSON.stringify(u.ubicacion.horario_atencion ?? null)
        )
          cambios.horario_atencion = horario;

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
        <label className="campo-form campo-ancho" htmlFor={`${ids}-horario`}>
          Horario de atención (JSON)
          <textarea
            id={`${ids}-horario`}
            name="horario_atencion"
            defaultValue={
              u.ubicacion.horario_atencion
                ? JSON.stringify(u.ubicacion.horario_atencion, null, 2)
                : ""
            }
            placeholder={'{"lunes":"08:00-17:00"}'}
            aria-describedby={`${ids}-horario-ayuda ${ids}-horario-error`}
          />
          <small id={`${ids}-horario-ayuda`}>
            Déjalo vacío si no existe un horario registrado.
          </small>
          <ErrorCampo
            campo="horario_atencion"
            error={operacion.error}
            id={`${ids}-horario-error`}
          />
        </label>
      </div>
    </Formulario>
  );
}
