import { cantidad } from "./carga";
import { Fragment, useEffect, useId, useRef, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "./auth";
import { motoristaSchema, type Motorista } from "./contratos-admin";
import { EditarCobertura } from "./CoberturaMotorista";
import { puedeAdministrarCobertura, textoCobertura } from "./cobertura";
import {
  Cabecera,
  Campo,
  Filtros,
  TablaRemota,
  usePaginaRemota,
} from "./admin-comunes";
import {
  Cargando,
  ErrorCampo,
  ErrorVista,
  Etiqueta,
  Panel,
  estados,
  numero,
  useConsulta,
} from "./componentes";
import {
  puedeVerReportes,
  empresaDeConsulta,
  puedeElegirEmpresa,
} from "./permisos";
import { EstadoAlmuerzo } from "./EstadoAlmuerzo";
import { Exito, Formulario, useOperacion } from "./formularios";
import { api, ApiError, ContratoError, parsear } from "./api";

export function Motoristas() {
  const [params] = useSearchParams();
  const id = params.get("perfil");
  return params.get("crear") === "1" ? (
    <Navigate to="/usuarios/nuevo" replace />
  ) : id ? (
    <PerfilMotoristaDirecto key={id} id={id} />
  ) : (
    <DirectorioMotoristas />
  );
}

function PerfilMotoristaDirecto({ id }: { id: string }) {
  const { perfil } = useAuth();
  const [edicion, setEdicion] = useState<"perfil" | "placa" | null>(null);
  const [mensaje, setMensaje] = useState("");
  const ruta = `/api/v1/repartidores/${encodeURIComponent(id)}/`;
  const consulta = useConsulta(async (signal) => {
    const motorista = parsear(
      motoristaSchema,
      await api.solicitar(ruta, { signal }),
    );
    if (motorista.id !== id) throw new ContratoError(["perfil de motorista"]);
    if (
      perfil?.empresa &&
      !puedeElegirEmpresa(perfil) &&
      motorista.empresa_id !== perfil.empresa.id
    )
      throw new ApiError(403, {
        detail: "El motorista no está dentro de tu empresa.",
      });
    return motorista;
  }, ruta);
  const m = consulta.datos;
  const puedeEditar = perfil?.permisos.includes("repartidor.administrar");
  const completarPlaca =
    m?.vehiculo &&
    !m.vehiculo.placa &&
    perfil?.permisos.includes("vehiculo.administrar");
  return (
    <>
      <Link className="enlace-volver" to="/motoristas">
        <ArrowLeft size={17} aria-hidden="true" /> Volver a motoristas
      </Link>
      <Cabecera
        titulo={
          m
            ? `${m.usuario.nombres} ${m.usuario.apellidos}`
            : "Perfil de motorista"
        }
        texto={m?.usuario.correo ?? "Consulta el perfil y su motocicleta."}
      />
      {mensaje && <Exito>{mensaje}</Exito>}
      {consulta.cargando && (
        <Cargando texto="Consultando perfil de motorista…" />
      )}
      {consulta.error != null && (
        <ErrorVista error={consulta.error} reintentar={consulta.recargar} />
      )}
      {m && (
        <Panel
          titulo="Perfil de motorista"
          extra={
            puedeEditar &&
            !edicion && (
              <button
                className="boton secundario"
                onClick={() => setEdicion(completarPlaca ? "placa" : "perfil")}
              >
                {completarPlaca ? "Completar placa" : "Editar motorista"}
              </button>
            )
          }
        >
          <dl className="datos-detalle">
            <div>
              <dt>Motocicleta</dt>
              <dd>
                {m.vehiculo
                  ? m.vehiculo.placa || "Placa pendiente"
                  : "Sin motocicleta registrada"}
              </dd>
            </div>
            <div>
              <dt>Departamento de operación</dt>
              <dd>{textoCobertura(m)}</dd>
            </div>
            <div>
              <dt>Estado operativo</dt>
              <dd>{estados[m.estado_operativo] ?? m.estado_operativo}</dd>
            </div>
          </dl>
        </Panel>
      )}
      {m && puedeEditar && edicion && (
        <EditarMotorista
          motorista={m}
          enfocarPlaca={edicion === "placa"}
          cerrar={() => setEdicion(null)}
          guardado={(texto) => {
            setMensaje(texto);
            setEdicion(null);
            consulta.recargar();
          }}
        />
      )}
    </>
  );
}

function DirectorioMotoristas() {
  const { perfil } = useAuth();
  const [params] = useSearchParams();
  const empresa = empresaDeConsulta(perfil, params.get("empresa_id"));
  const [mensaje, setMensaje] = useState("");
  const [cobertura, setCobertura] = useState<Motorista | null>(null);
  const [edicion, setEdicion] = useState<{
    id: string;
    enfocarPlaca?: boolean;
  } | null>(null);
  const botonEditar = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!edicion || edicion.enfocarPlaca) return;
    const fila = document.getElementById(`editar-motorista-${edicion.id}`);
    fila?.focus({ preventScroll: true });
    fila?.scrollIntoView({ block: "start" });
  }, [edicion]);
  const listado = usePaginaRemota("/api/v1/repartidores/", motoristaSchema, {
    empresa_id: puedeElegirEmpresa(perfil) ? "" : empresa,
    activo: params.get("activo") ?? "",
    estado_operativo: params.get("estado_operativo") ?? "",
    capacidad: params.get("capacidad") ?? "",
    en_almuerzo: params.get("en_almuerzo") ?? "",
    pais_operacion_id: params.get("pais_operacion_id") ?? "",
    departamento_operacion: params.get("departamento_operacion") ?? "",
    cobertura_configurada: params.get("cobertura_configurada") ?? "",
  });
  return (
    <>
      <Cabecera
        titulo="Motoristas"
        texto="Estado operativo, capacidad y límites calculados por el servidor."
        recargar={listado.recargar}
        cargando={listado.cargando}
        accion={
          perfil?.permisos.includes("empresa.ver") && (
            <Link
              className="boton secundario"
              to={`/limites-motoristas${puedeElegirEmpresa(perfil) && empresa ? `?empresa_id=${encodeURIComponent(empresa)}` : ""}`}
            >
              Límites compartidos
            </Link>
          )
        }
      />
      {cobertura && (
        <EditarCobertura
          key={cobertura.id}
          motorista={cobertura}
          cerrar={() => setCobertura(null)}
          guardada={() => {
            setCobertura(null);
            setMensaje("Cobertura de operación actualizada.");
            listado.recargar();
          }}
        />
      )}
      <Filtros empresa={!puedeElegirEmpresa(perfil)} error={listado.error}>
        <label htmlFor="cobertura_configurada">
          Cobertura
          <select
            id="cobertura_configurada"
            name="cobertura_configurada"
            defaultValue={params.get("cobertura_configurada") ?? ""}
          >
            <option value="">Todos</option>
            <option value="true">Configurada</option>
            <option value="false">Departamento pendiente</option>
          </select>
        </label>
        <label htmlFor="departamento_operacion">
          Departamento
          <input
            id="departamento_operacion"
            name="departamento_operacion"
            maxLength={150}
            defaultValue={params.get("departamento_operacion") ?? ""}
          />
        </label>
        <label htmlFor="pais_operacion_id">
          País de operación (ID)
          <input
            id="pais_operacion_id"
            name="pais_operacion_id"
            pattern="[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"
            defaultValue={params.get("pais_operacion_id") ?? ""}
          />
        </label>
        <label htmlFor="en_almuerzo">
          Almuerzo
          <select
            id="en_almuerzo"
            name="en_almuerzo"
            defaultValue={params.get("en_almuerzo") ?? ""}
          >
            <option value="">Todos</option>
            <option value="true">En almuerzo</option>
            <option value="false">Fuera de almuerzo</option>
          </select>
        </label>
        <label htmlFor="activo">
          Perfil
          <select
            id="activo"
            name="activo"
            defaultValue={params.get("activo") ?? ""}
          >
            <option value="">Todos</option>
            <option value="true">Activos</option>
            <option value="false">Inactivos</option>
          </select>
        </label>
        <label htmlFor="estado_operativo">
          Estado operativo
          <select
            id="estado_operativo"
            name="estado_operativo"
            defaultValue={params.get("estado_operativo") ?? ""}
          >
            <option value="">Todos</option>
            {[
              "OFFLINE",
              "AVAILABLE",
              "ON_ROUTE",
              "PAUSED",
              "OUT_OF_SERVICE",
            ].map((e) => (
              <option value={e} key={e}>
                {estados[e]}
              </option>
            ))}
          </select>
        </label>
      </Filtros>
      {mensaje && <Exito>{mensaje}</Exito>}
      <Panel titulo="Directorio de motoristas">
        <p className="panel-nota">
          Cada motorista tiene su propio cupo, calculado con los límites
          compartidos vigentes de su empresa o red.
        </p>
        <TablaRemota
          consulta={listado}
          tituloVacio="No hay motoristas para estos filtros"
        >
          {(items) => (
            <>
              {params.get("en_almuerzo") &&
                items.some((m) => m.en_almuerzo === undefined) && (
                  <p className="aviso" role="status">
                    El servidor todavía no informa el estado de almuerzo. No se
                    puede confirmar que haya aplicado este filtro.
                  </p>
                )}
              <div
                className="tabla-adaptable motoristas-listado"
                role="region"
                aria-label="Tabla de motoristas"
              >
                <table role="table">
                  <thead role="rowgroup">
                    <tr role="row">
                      <th role="columnheader" scope="col">
                        Motorista
                      </th>
                      <th role="columnheader" scope="col">
                        Motocicleta
                      </th>
                      <th
                        className="motoristas-columna-estado"
                        role="columnheader"
                        scope="col"
                      >
                        Estado
                      </th>
                      <th role="columnheader" scope="col">
                        Almuerzo
                      </th>
                      <th role="columnheader" scope="col">
                        Departamento de operación
                      </th>
                      <th role="columnheader" scope="col">
                        Carga actual
                      </th>
                      <th role="columnheader" scope="col">
                        Cupo disponible
                      </th>
                      <th role="columnheader" scope="col">
                        Acciones
                      </th>
                    </tr>
                  </thead>
                  <tbody role="rowgroup">
                    {items.map((m) => (
                      <Fragment key={m.id}>
                        <tr role="row" className="fila-resumen">
                          <td role="cell" className="celda-ancha">
                            <strong>
                              {m.usuario.nombres} {m.usuario.apellidos}
                            </strong>
                            <small>{m.usuario.correo}</small>
                            <small>
                              {m.activo ? "Perfil activo" : "Perfil inactivo"}
                            </small>
                          </td>
                          <td role="cell">
                            <span
                              className="tarjeta-etiqueta"
                              aria-hidden="true"
                            >
                              Motocicleta
                            </span>
                            {m.vehiculo ? (
                              <>
                                <strong>
                                  {m.vehiculo.placa || "Placa pendiente"}
                                </strong>
                                {(m.vehiculo.marca ||
                                  m.vehiculo.modelo ||
                                  m.vehiculo.anio) && (
                                  <small>
                                    {[
                                      m.vehiculo.marca,
                                      m.vehiculo.modelo,
                                      m.vehiculo.anio,
                                    ]
                                      .filter(Boolean)
                                      .join(" ")}
                                  </small>
                                )}
                                {!m.vehiculo.placa &&
                                  perfil?.permisos.includes(
                                    "repartidor.administrar",
                                  ) &&
                                  perfil.permisos.includes(
                                    "vehiculo.administrar",
                                  ) && (
                                    <button
                                      className="boton texto"
                                      aria-expanded={edicion?.id === m.id}
                                      aria-controls={`editar-motorista-${m.id}`}
                                      onClick={(event) => {
                                        botonEditar.current =
                                          event.currentTarget;
                                        setCobertura(null);
                                        if (edicion?.id === m.id)
                                          document
                                            .getElementById(
                                              `motorista-${m.id}-placa`,
                                            )
                                            ?.focus();
                                        else
                                          setEdicion({
                                            id: m.id,
                                            enfocarPlaca: true,
                                          });
                                      }}
                                    >
                                      Completar placa
                                    </button>
                                  )}
                              </>
                            ) : (
                              "Sin motocicleta registrada"
                            )}
                          </td>
                          <td role="cell">
                            <span
                              className="tarjeta-etiqueta"
                              aria-hidden="true"
                            >
                              Estado
                            </span>
                            <Etiqueta>
                              {estados[m.estado_operativo] ??
                                m.estado_operativo}
                            </Etiqueta>
                            <small>{estados[m.capacidad] ?? m.capacidad}</small>
                          </td>
                          <td role="cell">
                            <span
                              className="tarjeta-etiqueta"
                              aria-hidden="true"
                            >
                              Almuerzo
                            </span>
                            <EstadoAlmuerzo motorista={m} />
                          </td>
                          <td role="cell">
                            <span
                              className="tarjeta-etiqueta"
                              aria-hidden="true"
                            >
                              Departamento de operación
                            </span>
                            <Etiqueta
                              tono={
                                m.cobertura_configurada === false ? "ambar" : ""
                              }
                            >
                              {textoCobertura(m)}
                            </Etiqueta>
                            {m.cobertura_configurada === false && (
                              <small>
                                No recibirá solicitudes nuevas hasta configurar
                                la cobertura.
                              </small>
                            )}
                            {puedeElegirEmpresa(perfil) &&
                              m.pais_operacion_id && (
                                <small>País (ID): {m.pais_operacion_id}</small>
                              )}
                          </td>
                          <td role="cell">
                            <span
                              className="tarjeta-etiqueta"
                              aria-hidden="true"
                            >
                              Carga actual
                            </span>
                            <strong>
                              {numero(m.tubos_comprometidos)} /{" "}
                              {numero(m.limite_tubos)} tubos
                            </strong>
                            <small>
                              {cantidad(m.frascos_comprometidos)} /{" "}
                              {cantidad(m.limite_frascos)} frascos
                            </small>
                            <small>
                              {m.solicitudes_activas} / {m.limite_solicitudes}{" "}
                              solicitudes activas
                            </small>
                            {(m.solicitudes_sin_cantidad_frascos ===
                              undefined ||
                              m.solicitudes_sin_cantidad_frascos > 0) && (
                              <small className="advertencia-texto">
                                Frascos sin registrar:{" "}
                                {cantidad(m.solicitudes_sin_cantidad_frascos)}
                              </small>
                            )}
                            {m.solicitudes_sin_cantidad_tubos > 0 && (
                              <small className="advertencia-texto">
                                Carga parcial:{" "}
                                {m.solicitudes_sin_cantidad_tubos} sin cantidad
                              </small>
                            )}
                          </td>
                          <td role="cell">
                            <span
                              className="tarjeta-etiqueta"
                              aria-hidden="true"
                            >
                              Cupo disponible
                            </span>
                            {numero(m.tubos_disponibles)} tubos
                            <small>
                              {cantidad(m.frascos_disponibles)} frascos
                            </small>
                            <small>
                              {m.puede_recibir_solicitudes
                                ? "Puede recibir solicitudes"
                                : "No puede recibir solicitudes"}
                            </small>
                          </td>
                          <td role="cell" className="celda-ancha">
                            <div className="acciones-celda">
                              {puedeAdministrarCobertura(
                                perfil,
                                m.empresa_id,
                              ) && (
                                <button
                                  className="boton texto"
                                  onClick={() => {
                                    setEdicion(null);
                                    setCobertura(m);
                                  }}
                                  aria-label={`Configurar departamento de ${m.usuario.nombres} ${m.usuario.apellidos}`}
                                >
                                  Configurar departamento
                                </button>
                              )}
                              {perfil?.permisos.includes(
                                "repartidor.administrar",
                              ) && (
                                <button
                                  className="boton texto"
                                  aria-expanded={edicion?.id === m.id}
                                  aria-controls={`editar-motorista-${m.id}`}
                                  onClick={(event) => {
                                    botonEditar.current = event.currentTarget;
                                    setCobertura(null);
                                    setEdicion(
                                      edicion?.id === m.id
                                        ? null
                                        : { id: m.id },
                                    );
                                  }}
                                >
                                  {edicion?.id === m.id
                                    ? "Cerrar edición"
                                    : "Editar motorista"}
                                </button>
                              )}
                              {perfil && puedeVerReportes(perfil) && (
                                <Link
                                  className="boton texto"
                                  to={`/motoristas/${m.id}`}
                                >
                                  Ver resumen
                                </Link>
                              )}
                            </div>
                          </td>
                        </tr>
                        {edicion?.id === m.id && (
                          <tr role="row" className="fila-edicion">
                            <td
                              role="cell"
                              colSpan={8}
                              id={`editar-motorista-${m.id}`}
                              tabIndex={-1}
                            >
                              <EditarMotorista
                                motorista={m}
                                enfocarPlaca={edicion.enfocarPlaca}
                                cerrar={() => {
                                  setEdicion(null);
                                  botonEditar.current?.focus();
                                }}
                                guardado={(texto) => {
                                  setEdicion(null);
                                  setMensaje(texto);
                                  listado.recargar();
                                }}
                              />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </TablaRemota>
      </Panel>
    </>
  );
}

function EditarMotorista({
  motorista,
  enfocarPlaca = false,
  cerrar,
  guardado,
}: {
  motorista: Motorista;
  enfocarPlaca?: boolean;
  cerrar: () => void;
  guardado: (texto: string) => void;
}) {
  const { perfil } = useAuth();
  const puedeEditarUsuario = Boolean(
    perfil?.permisos.includes("usuario.administrar"),
  );
  const puedeEditarVehiculo = Boolean(
    perfil?.permisos.includes("vehiculo.administrar"),
  );
  const operacion = useOperacion();
  const [confirmacion, setConfirmacion] = useState<{
    placa: string;
    cambios: Record<string, unknown>;
  } | null>(null);
  const nombreCompleto = `${motorista.usuario.nombres} ${motorista.usuario.apellidos}`;
  const prefijo = `motorista-${motorista.id}`;
  const placaActual = motorista.vehiculo?.placa ?? "";

  useEffect(() => {
    if (enfocarPlaca) document.getElementById(`${prefijo}-placa`)?.focus();
  }, [enfocarPlaca, prefijo]);

  async function enviarCambios(cambios: Record<string, unknown>) {
    const actualizado = parsear(
      motoristaSchema,
      await api.solicitar(
        `/api/v1/repartidores/${encodeURIComponent(motorista.id)}/`,
        {
          method: "PATCH",
          body: JSON.stringify(cambios),
        },
      ),
    );
    if (actualizado.id !== motorista.id)
      throw new ContratoError(["perfil de motorista"]);
    guardado(
      !placaActual && actualizado.vehiculo?.placa
        ? "Placa registrada."
        : "Motorista actualizado.",
    );
  }

  return (
    <Formulario
      titulo={`Editar ${nombreCompleto}`}
      operacion={operacion}
      cancelar={cerrar}
      textoGuardar="Guardar motorista y motocicleta"
      camposIds={{
        activo: `${prefijo}-activo`,
        "usuario.nombres": `${prefijo}-nombres`,
        "usuario.apellidos": `${prefijo}-apellidos`,
        "usuario.telefono": `${prefijo}-telefono`,
        vehiculo: `${prefijo}-vehiculo`,
        "vehiculo.placa": `${prefijo}-placa`,
        "vehiculo.marca": `${prefijo}-marca`,
        "vehiculo.modelo": `${prefijo}-modelo`,
        "vehiculo.anio": `${prefijo}-anio`,
        "vehiculo.notas": `${prefijo}-notas`,
        "vehiculo.estado": `${prefijo}-estado`,
      }}
      aviso={
        <p className="ayuda-form">
          Aquí se modifica el perfil y su motocicleta. El departamento, estado
          operativo y cupos conservan sus controles independientes.
        </p>
      }
      enviar={async (datos) => {
        const cambios: Record<string, unknown> = {};
        let placaReemplazo = "";
        const activo = datos.get("activo") === "true";
        if (activo !== motorista.activo) cambios.activo = activo;

        if (puedeEditarUsuario) {
          const usuario: Record<string, unknown> = {};
          const nombres = String(datos.get("usuario.nombres") ?? "").trim();
          const apellidos = String(datos.get("usuario.apellidos") ?? "").trim();
          const telefono =
            String(datos.get("usuario.telefono") ?? "").trim() || null;
          if (nombres !== motorista.usuario.nombres) usuario.nombres = nombres;
          if (apellidos !== motorista.usuario.apellidos)
            usuario.apellidos = apellidos;
          if (telefono !== motorista.usuario.telefono)
            usuario.telefono = telefono;
          if (Object.keys(usuario).length) cambios.usuario = usuario;
        }

        if (puedeEditarVehiculo) {
          const actual = motorista.vehiculo;
          const placa = String(datos.get("vehiculo.placa") ?? "")
            .trim()
            .toUpperCase();
          const marca =
            String(datos.get("vehiculo.marca") ?? "").trim() || null;
          const modelo =
            String(datos.get("vehiculo.modelo") ?? "").trim() || null;
          const anio = datos.get("vehiculo.anio")
            ? Number(datos.get("vehiculo.anio"))
            : null;
          const notas =
            String(datos.get("vehiculo.notas") ?? "").trim() || null;
          const estado = datos.get("vehiculo.estado");
          const reemplazo = Boolean(
            placaActual && placa && placa !== placaActual,
          );
          if (reemplazo) placaReemplazo = placa;
          const vehiculo: Record<string, unknown> = {};
          if (!actual || reemplazo) {
            if (placa) vehiculo.placa = placa;
            if (marca) vehiculo.marca = marca;
            if (modelo) vehiculo.modelo = modelo;
            if (anio !== null) vehiculo.anio = anio;
            if (notas) vehiculo.notas = notas;
            if (estado && estado !== "ACTIVO") vehiculo.estado = estado;
          } else {
            if (placa && placa !== placaActual) vehiculo.placa = placa;
            if (marca !== (actual.marca ?? null)) vehiculo.marca = marca;
            if (modelo !== (actual.modelo ?? null)) vehiculo.modelo = modelo;
            if (anio !== (actual.anio ?? null)) vehiculo.anio = anio;
            if (notas !== (actual.notas ?? null)) vehiculo.notas = notas;
            if (estado && estado !== actual.estado) vehiculo.estado = estado;
          }
          if (Object.keys(vehiculo).length) cambios.vehiculo = vehiculo;
        }

        if (Object.keys(cambios).length === 0)
          throw new ApiError(400, {
            detail: "No has realizado cambios en el motorista.",
          });
        const motivo = String(datos.get("motivo") ?? "").trim();
        if (motivo) cambios.motivo = motivo;

        if (placaReemplazo) setConfirmacion({ placa: placaReemplazo, cambios });
        else await enviarCambios(cambios);
      }}
    >
      {puedeEditarUsuario ? (
        <div className="form-grid">
          <Campo
            nombre="usuario.nombres"
            id={`${prefijo}-nombres`}
            etiqueta="Nombres"
            defaultValue={motorista.usuario.nombres}
            required
            error={operacion.error}
          />
          <Campo
            nombre="usuario.apellidos"
            id={`${prefijo}-apellidos`}
            etiqueta="Apellidos"
            defaultValue={motorista.usuario.apellidos}
            required
            error={operacion.error}
          />
          <Campo
            nombre="usuario.telefono"
            id={`${prefijo}-telefono`}
            etiqueta="Teléfono"
            type="tel"
            defaultValue={motorista.usuario.telefono ?? ""}
            error={operacion.error}
          />
        </div>
      ) : (
        <p className="aviso">
          Los datos personales requieren permiso para administrar usuarios.
        </p>
      )}
      {puedeEditarVehiculo ? (
        <section
          className="bloque-form"
          id={`${prefijo}-vehiculo`}
          aria-labelledby={`${prefijo}-vehiculo-titulo`}
          tabIndex={-1}
        >
          <h3 id={`${prefijo}-vehiculo-titulo`}>Motocicleta propia</h3>
          <p className="ayuda-form">
            {placaActual
              ? "Cambiar la placa registra una motocicleta de reemplazo y conserva el historial de la anterior."
              : "Puedes guardar los datos de la moto y registrar su placa más adelante."}
          </p>
          <div className="form-grid">
            <Campo
              nombre="vehiculo.placa"
              id={`${prefijo}-placa`}
              etiqueta="Placa"
              defaultValue={placaActual}
              maxLength={32}
              error={operacion.error}
            />
            {motorista.vehiculo && (
              <label className="campo-form" htmlFor={`${prefijo}-estado`}>
                Estado de la motocicleta
                <select
                  id={`${prefijo}-estado`}
                  name="vehiculo.estado"
                  defaultValue={motorista.vehiculo?.estado ?? "ACTIVO"}
                  aria-describedby={`${prefijo}-estado-error`}
                >
                  <option value="ACTIVO" disabled={!placaActual}>
                    Activo
                  </option>
                  <option value="MANTENIMIENTO">Mantenimiento</option>
                  <option value="FUERA_SERVICIO">Fuera de servicio</option>
                  <option value="INACTIVO">Inactivo</option>
                </select>
                <ErrorCampo
                  campo="vehiculo.estado"
                  error={operacion.error}
                  id={`${prefijo}-estado-error`}
                />
              </label>
            )}
            <Campo
              nombre="vehiculo.marca"
              id={`${prefijo}-marca`}
              etiqueta="Marca (opcional)"
              defaultValue={motorista.vehiculo?.marca ?? ""}
              maxLength={80}
              error={operacion.error}
            />
            <Campo
              nombre="vehiculo.modelo"
              id={`${prefijo}-modelo`}
              etiqueta="Modelo (opcional)"
              defaultValue={motorista.vehiculo?.modelo ?? ""}
              maxLength={80}
              error={operacion.error}
            />
            <Campo
              nombre="vehiculo.anio"
              id={`${prefijo}-anio`}
              etiqueta="Año (opcional)"
              type="number"
              min={1900}
              max={9999}
              step={1}
              defaultValue={motorista.vehiculo?.anio ?? ""}
              error={operacion.error}
            />
            <Campo
              nombre="vehiculo.notas"
              id={`${prefijo}-notas`}
              etiqueta="Notas (opcional)"
              defaultValue={motorista.vehiculo?.notas ?? ""}
              error={operacion.error}
            />
          </div>
        </section>
      ) : (
        <p className="aviso">
          Los datos de la motocicleta requieren permiso para administrar
          vehículos.
        </p>
      )}
      <div className="form-grid separacion-form">
        <label className="campo-form" htmlFor={`${prefijo}-activo`}>
          Estado del perfil
          <select
            id={`${prefijo}-activo`}
            name="activo"
            defaultValue={String(motorista.activo)}
            aria-describedby={`${prefijo}-activo-error`}
          >
            <option value="true">Activo</option>
            <option value="false">Inactivo</option>
          </select>
          <ErrorCampo
            campo="activo"
            error={operacion.error}
            id={`${prefijo}-activo-error`}
          />
        </label>
        <Campo
          nombre="motivo"
          id={`${prefijo}-motivo`}
          etiqueta="Motivo del cambio (opcional)"
          error={operacion.error}
        />
      </div>
      {confirmacion && (
        <ConfirmarReemplazo
          placaActual={placaActual}
          placaNueva={confirmacion.placa}
          cancelar={() => setConfirmacion(null)}
          confirmar={() => {
            setConfirmacion(null);
            void operacion.ejecutar(() => enviarCambios(confirmacion.cambios));
          }}
        />
      )}
    </Formulario>
  );
}

function ConfirmarReemplazo({
  placaActual,
  placaNueva,
  cancelar,
  confirmar,
}: {
  placaActual: string;
  placaNueva: string;
  cancelar: () => void;
  confirmar: () => void;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const elemento = dialogo.current;
    elemento?.showModal();
    return () => elemento?.close();
  }, []);

  function cerrar(accion: () => void) {
    dialogo.current?.close();
    accion();
  }

  return (
    <dialog
      className="confirmar-reemplazo-moto"
      ref={dialogo}
      aria-labelledby={`${id}-titulo`}
      aria-describedby={`${id}-descripcion`}
      onCancel={(e) => {
        e.preventDefault();
        cerrar(cancelar);
      }}
    >
      <h2 id={`${id}-titulo`}>Confirmar reemplazo de motocicleta</h2>
      <p id={`${id}-descripcion`}>
        La placa nueva registra otra motocicleta. La anterior conserva su
        historial.
      </p>
      <dl>
        <div>
          <dt>Placa actual</dt>
          <dd>{placaActual}</dd>
        </div>
        <div>
          <dt>Placa nueva</dt>
          <dd>{placaNueva}</dd>
        </div>
      </dl>
      <div className="acciones-form">
        <button
          type="button"
          className="boton secundario"
          onClick={() => cerrar(cancelar)}
        >
          Volver a editar
        </button>
        <button
          type="button"
          className="boton primario"
          onClick={() => cerrar(confirmar)}
        >
          Confirmar reemplazo
        </button>
      </div>
    </dialog>
  );
}
