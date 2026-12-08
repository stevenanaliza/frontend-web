import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Link,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { ArrowLeft, Pencil, Check, LockKeyhole } from "lucide-react";
import { useAuth } from "./auth";
import { api, ApiError, parsear } from "./api";
import { usuarioSchema, rolesHistorialSchema } from "./contratos-admin";
import { Cabecera, Campo, ErroresFormulario } from "./admin-comunes";
import {
  Cargando,
  ErrorCampo,
  ErrorVista,
  Etiqueta,
  Panel,
  Vacio,
  fechaHora,
  useConsulta,
} from "./componentes";
import type { z } from "zod";
import { AsignarRol, RestablecerContrasena } from "./GestionUsuarios";
import { Formulario, useOperacion } from "./formularios";
import {
  puedeDelegarGlobal,
  puedeDelegarRol,
  puedeAdministrarUsuario,
} from "./permisos";

function EdicionUsuario({
  usuario,
  enfocarEstado,
  cerrar,
  guardado,
}: {
  usuario: z.infer<typeof usuarioSchema>;
  enfocarEstado: boolean;
  cerrar: () => void;
  guardado: () => void;
}) {
  const { perfil } = useAuth();
  const [error, setError] = useState<unknown>(null);
  const [ocupado, setOcupado] = useState(false);
  const enviando = useRef(false);
  const formulario = useRef<HTMLFormElement>(null);
  const [estado, setEstado] = useState(usuario.estado);
  useEffect(() => {
    const campo = enfocarEstado ? "estado" : "nombres";
    formulario.current
      ?.querySelector<HTMLElement>(`[name="${campo}"]`)
      ?.focus();
  }, [enfocarEstado]);
  async function guardar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (enviando.current) return;
    enviando.current = true;
    setOcupado(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    try {
      parsear(
        usuarioSchema,
        await api.solicitar(
          `/api/v1/usuarios/${encodeURIComponent(usuario.id)}/`,
          {
            method: "PATCH",
            body: JSON.stringify({
              nombres: String(form.get("nombres")).trim(),
              apellidos: String(form.get("apellidos")).trim(),
              telefono: String(form.get("telefono")).trim() || null,
              estado,
            }),
          },
        ),
      );
      guardado();
    } catch (e) {
      setError(e);
    } finally {
      enviando.current = false;
      setOcupado(false);
    }
  }
  return (
    <Panel titulo="Editar usuario" className="formulario-edicion">
      <form ref={formulario} onSubmit={guardar}>
        <ErroresFormulario error={error} />
        <div className="form-grid">
          <Campo
            nombre="nombres"
            etiqueta="Nombres"
            defaultValue={usuario.nombres}
            required
            error={error}
          />
          <Campo
            nombre="apellidos"
            etiqueta="Apellidos"
            defaultValue={usuario.apellidos}
            required
            error={error}
          />
          <Campo
            nombre="telefono"
            etiqueta="Teléfono"
            type="tel"
            defaultValue={usuario.telefono ?? ""}
            error={error}
          />
          <label className="campo-form" htmlFor="estado">
            Estado
            <select
              name="estado"
              id="estado"
              value={estado}
              onChange={(e) => setEstado(e.target.value)}
              aria-describedby="estado-error"
            >
              <option value="ACTIVO">Activo</option>
              <option
                value="INACTIVO"
                disabled={perfil?.usuario.id === usuario.id}
              >
                Inactivo
              </option>
              <option
                value="SUSPENDIDO"
                disabled={perfil?.usuario.id === usuario.id}
              >
                Suspendido
              </option>
            </select>
            <ErrorCampo campo="estado" error={error} />
          </label>
        </div>
        {estado !== "ACTIVO" && estado !== usuario.estado && (
          <p className="aviso">
            Este cambio revocará las sesiones del usuario. Si es motorista, el
            backend aplicará sus reglas de recuperación y reasignación de
            servicios.
          </p>
        )}
        <div className="acciones-form">
          <button
            type="button"
            className="boton secundario"
            disabled={ocupado}
            onClick={cerrar}
          >
            Cancelar
          </button>
          <button className="boton primario" disabled={ocupado}>
            {ocupado ? "Guardando…" : "Guardar cambios"}
          </button>
        </div>
      </form>
    </Panel>
  );
}
function HistorialRoles({
  id,
  administra,
  actualizado,
}: {
  id: string;
  administra: boolean;
  actualizado: () => void;
}) {
  const { perfil } = useAuth();
  const [revocar, setRevocar] = useState<{ id: string; nombre: string } | null>(
    null,
  );
  const operacion = useOperacion();
  const ruta = `/api/v1/usuarios/${encodeURIComponent(id)}/roles/`;
  const roles = useConsulta(
    async (signal) =>
      parsear(rolesHistorialSchema, await api.solicitar(ruta, { signal })),
    ruta,
  );
  return (
    <Panel titulo="Historial de roles" className="separacion-panel">
      {roles.cargando ? (
        <Cargando />
      ) : roles.error ? (
        <ErrorVista error={roles.error} reintentar={roles.recargar} />
      ) : (
        roles.datos && (
          <>
            {roles.datos.resultados.length ? (
              <div
                className="tabla-scroll"
                role="region"
                aria-label="Roles del usuario"
                tabIndex={0}
              >
                <table>
                  <thead>
                    <tr>
                      <th>Rol</th>
                      <th>Alcance</th>
                      <th>Estado</th>
                      <th>Asignación (UTC)</th>
                      <th>Revocación (UTC)</th>
                      {administra && <th>Acción</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {roles.datos.resultados.map((r) => (
                      <tr key={r.id}>
                        <td>
                          <strong>{r.rol.nombre}</strong>
                          <small className="celda-texto">
                            {r.rol.descripcion}
                          </small>
                        </td>
                        <td>
                          {r.tipo_alcance === "GLOBAL"
                            ? "Global"
                            : r.tipo_alcance === "EMPRESA"
                              ? "Empresa"
                              : "Sucursal"}
                        </td>
                        <td>
                          <Etiqueta tono={r.activo ? "verde" : ""}>
                            {r.activo ? "Vigente" : "Revocado"}
                          </Etiqueta>
                        </td>
                        <td>{fechaHora(r.asignado_en, "UTC")}</td>
                        <td>
                          {r.revocado_en
                            ? fechaHora(r.revocado_en, "UTC")
                            : "Sin revocación"}
                        </td>
                        {administra && (
                          <td>
                            {r.activo &&
                              (r.tipo_alcance !== "GLOBAL" ||
                                puedeDelegarGlobal(perfil)) &&
                              puedeDelegarRol(perfil, r.rol.codigo) && (
                                <button
                                  className="boton secundario"
                                  onClick={() =>
                                    setRevocar({
                                      id: r.id,
                                      nombre: r.rol.nombre,
                                    })
                                  }
                                >
                                  Revocar {r.rol.nombre}
                                </button>
                              )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Vacio
                titulo="Sin asignaciones de rol"
                texto="No hay asignaciones visibles para esta cuenta."
              />
            )}
          </>
        )
      )}
      {revocar && (
        <Formulario
          titulo={`Revocar rol: ${revocar.nombre}`}
          operacion={operacion}
          cancelar={() => setRevocar(null)}
          textoGuardar="Confirmar revocación"
          aviso={
            <p className="aviso">
              La revocación conserva el historial y cierra las sesiones del
              usuario. El servidor protege los últimos administradores y valida
              la delegación.
            </p>
          }
          enviar={async () => {
            await api.solicitar(
              `/api/v1/usuarios/${encodeURIComponent(id)}/roles/${encodeURIComponent(revocar.id)}/`,
              { method: "DELETE" },
            );
            setRevocar(null);
            if (perfil?.usuario.id === id) await api.limpiar();
            else {
              roles.recargar();
              actualizado();
            }
          }}
        >
          <label className="confirmacion">
            <input type="checkbox" required />
            Confirmo la revocación de este rol.
          </label>
        </Formulario>
      )}
    </Panel>
  );
}

function EnlaceRecuperacion({
  correo,
  cerrar,
  solicitado,
}: {
  correo: string;
  cerrar: () => void;
  solicitado: () => void;
}) {
  const operacion = useOperacion();
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => panel.current?.focus(), []);
  return (
    <div className="separacion-panel" ref={panel} tabIndex={-1}>
      <Formulario
        titulo="Enviar enlace de recuperación"
        operacion={operacion}
        cancelar={cerrar}
        textoGuardar="Enviar enlace por correo"
        enviar={async () => {
          try {
            await api.solicitarRecuperacion(correo);
            solicitado();
          } catch (error) {
            if (error instanceof ApiError && error.status === 404) {
              throw new ApiError(404, {
                detail:
                  "La recuperación por correo no está disponible en este entorno.",
              });
            }
            throw error;
          }
        }}
      >
        <p className="contexto-form">
          Correo de la cuenta <strong>{correo}</strong>
        </p>
        <p className="ayuda-form">
          El usuario podrá elegir una nueva contraseña desde el enlace. El
          cambio se aplica al guardar la nueva contraseña.
        </p>
      </Formulario>
    </div>
  );
}

export function DetalleUsuario() {
  const { id = "" } = useParams();
  const { perfil } = useAuth();
  const ubicacion = useLocation();
  const [params, setParams] = useSearchParams();
  const [mensaje, setMensaje] = useState(
    typeof ubicacion.state?.mensaje === "string" ? ubicacion.state.mensaje : "",
  );
  const ruta = `/api/v1/usuarios/${encodeURIComponent(id)}/`;
  const usuario = useConsulta(
    async (signal) =>
      parsear(usuarioSchema, await api.solicitar(ruta, { signal })),
    ruta,
  );
  const administra = Boolean(
    usuario.datos && puedeAdministrarUsuario(perfil, usuario.datos),
  );
  const puedeGestionarRoles =
    administra && perfil?.permisos.includes("rol.asignar") === true;
  const puedeRecuperar = administra && usuario.datos?.estado === "ACTIVO";
  const accion = administra ? params.get("accion") : null;
  const editando = accion === "editar" || accion === "estado";
  const recuperando = puedeRecuperar && accion === "recuperar";
  const nuevoRol = puedeGestionarRoles && accion === "roles";
  const password = accion === "temporal";
  const accionAbierta = editando || recuperando || nuevoRol || password;
  const volver = ubicacion.state?.volverUsuarios;

  function cambiarAccion(modo: string) {
    setMensaje("");
    setParams(modo ? { accion: modo } : {}, {
      replace: true,
      state: ubicacion.state,
    });
  }
  function completar(confirmacion: string, recargar = false) {
    cambiarAccion("");
    setMensaje(confirmacion);
    if (recargar) usuario.recargar();
  }

  return (
    <>
      <Link
        to={{
          pathname: "/usuarios",
          search: typeof volver?.search === "string" ? volver.search : "",
        }}
        state={{ buscarUsuario: volver?.buscarUsuario }}
        className="enlace-volver"
      >
        <ArrowLeft size={17} aria-hidden="true" />
        Volver a usuarios
      </Link>
      <Cabecera
        titulo={
          usuario.datos
            ? `${usuario.datos.nombres} ${usuario.datos.apellidos}`
            : "Detalle del usuario"
        }
        texto="Perfil administrativo e historial de autorizaciones."
        recargar={usuario.recargar}
        cargando={usuario.cargando}
        accion={
          administra && !accionAbierta ? (
            <button
              className="boton primario"
              onClick={() => cambiarAccion("editar")}
            >
              <Pencil size={16} aria-hidden="true" />
              Editar usuario
            </button>
          ) : undefined
        }
      />
      {mensaje && (
        <div className="exito" role="status">
          <Check size={17} aria-hidden="true" />
          {mensaje}
        </div>
      )}
      {usuario.cargando ? (
        <Cargando />
      ) : usuario.error ? (
        <ErrorVista error={usuario.error} reintentar={usuario.recargar} />
      ) : (
        usuario.datos && (
          <>
            {editando ? (
              <EdicionUsuario
                key={usuario.datos.id}
                usuario={usuario.datos}
                enfocarEstado={accion === "estado"}
                cerrar={() => cambiarAccion("")}
                guardado={() =>
                  completar("Cambios del usuario guardados.", true)
                }
              />
            ) : (
              <Panel titulo="Datos del usuario">
                <dl className="datos-detalle">
                  <div>
                    <dt>Correo electrónico</dt>
                    <dd>{usuario.datos.correo}</dd>
                  </div>
                  <div>
                    <dt>Teléfono</dt>
                    <dd>{usuario.datos.telefono || "Sin teléfono"}</dd>
                  </div>
                  <div>
                    <dt>Estado</dt>
                    <dd>
                      {usuario.datos.estado === "ACTIVO"
                        ? "Activo"
                        : usuario.datos.estado === "SUSPENDIDO"
                          ? "Suspendido"
                          : "Inactivo"}
                    </dd>
                  </div>
                  <div>
                    <dt>Fecha de alta (UTC)</dt>
                    <dd>{fechaHora(usuario.datos.creado_en, "UTC")}</dd>
                  </div>
                </dl>
              </Panel>
            )}
            {administra && !accionAbierta && (
              <div className="acciones separacion-panel">
                {puedeRecuperar && (
                  <button
                    className="boton secundario"
                    onClick={() => cambiarAccion("recuperar")}
                  >
                    <LockKeyhole size={16} aria-hidden="true" />
                    Enviar enlace de recuperación
                  </button>
                )}
                <button
                  className="boton secundario"
                  onClick={() => cambiarAccion("temporal")}
                >
                  Restablecer contraseña
                </button>
                {puedeGestionarRoles && (
                  <button
                    className="boton secundario"
                    onClick={() => cambiarAccion("roles")}
                  >
                    Asignar rol
                  </button>
                )}
              </div>
            )}
            {recuperando && (
              <EnlaceRecuperacion
                key={id}
                correo={usuario.datos.correo}
                cerrar={() => cambiarAccion("")}
                solicitado={() =>
                  completar(
                    "Solicitud de recuperación recibida. Si la cuenta permite recuperación, el enlace llegará al correo del usuario.",
                  )
                }
              />
            )}
            {password && (
              <RestablecerContrasena
                usuarioId={id}
                nombre={`${usuario.datos.nombres} ${usuario.datos.apellidos}`}
                cerrar={() => cambiarAccion("")}
                guardado={completar}
              />
            )}
            {nuevoRol && (
              <AsignarRol
                usuarioId={id}
                empresaId={usuario.datos.empresa_id}
                sucursalId={usuario.datos.sucursal_id}
                cerrar={() => cambiarAccion("")}
                guardado={() => completar("Rol asignado.", true)}
              />
            )}
            <HistorialRoles
              id={id}
              administra={puedeGestionarRoles}
              actualizado={() => {
                setMensaje("Rol revocado.");
                usuario.recargar();
              }}
            />
          </>
        )
      )}
    </>
  );
}
