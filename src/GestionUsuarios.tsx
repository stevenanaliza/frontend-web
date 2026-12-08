import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "./auth";
import { api, ApiError, consulta, parsear } from "./api";
import {
  rolesAsignablesSchema,
  usuarioSchema,
  type Motorista,
} from "./contratos-admin";
import { avisoRestablecimientoSchema, type Perfil } from "./contratos";
import { Cabecera, Campo } from "./admin-comunes";
import {
  CoberturaAltaMotorista,
  CuentaMotoristaExistente,
  MotocicletaAltaMotorista,
  crearPerfilMotorista,
  idsAltaMotorista,
} from "./AltaMotorista";
import {
  Cargando,
  ErrorCampo,
  ErrorVista,
  Panel,
  Vacio,
  useConsulta,
} from "./componentes";
import {
  AlcanceCampos,
  EmpresaCampo,
  Exito,
  Formulario,
  Password,
  payloadAlcance,
  useAlcance,
  useOperacion,
  type Alcance,
} from "./formularios";
import {
  puedeCompletarPerfilMotorista,
  puedeCrearCuenta,
  puedeDelegarGlobal,
  puedeDelegarRol,
  puedeElegirEmpresa,
  puedeElegirEmpresaMotoristas,
} from "./permisos";

function requiereSucursal(rol: string) {
  return rol === "SOLICITANTE_CORPORATIVO" || rol === "SOLICITANTE_EXTERNO";
}

function esRolMotorista(rol: string) {
  return rol === "REPARTIDOR_CORPORATIVO" || rol === "REPARTIDOR_RED";
}

function validarContexto(alcance: Alcance, rol: string, perfil: Perfil | null) {
  const errores: Record<string, string[]> = {};
  if (alcance.tipo_alcance === "GLOBAL" && !puedeDelegarGlobal(perfil))
    errores.tipo_alcance = ["Selecciona un alcance autorizado."];
  if (alcance.tipo_alcance !== "GLOBAL" && !alcance.empresa_id)
    errores.empresa_id = ["Selecciona una empresa."];
  if (alcance.tipo_alcance === "SUCURSAL" && !alcance.sucursal_id)
    errores.sucursal_id = ["Selecciona una sucursal."];
  if (requiereSucursal(rol) && alcance.tipo_alcance !== "SUCURSAL")
    errores.tipo_alcance = ["Selecciona una sucursal para este rol."];
  if (!rol || !puedeDelegarRol(perfil, rol))
    errores.rol_codigo = ["Selecciona un rol autorizado."];
  if (Object.keys(errores).length) throw new ApiError(400, errores);
}
function RolesAsignables({
  alcance,
  valor,
  cambiar,
  error,
  altaUsuario = false,
}: {
  alcance: Alcance;
  valor: string;
  cambiar: (rol: string) => void;
  error: unknown;
  altaUsuario?: boolean;
}) {
  const { perfil } = useAuth();
  if (alcance.tipo_alcance === "GLOBAL" && !puedeDelegarGlobal(perfil))
    return (
      <Vacio
        titulo="Alcance global no disponible"
        texto="Selecciona una empresa o sucursal dentro de tu alcance."
      />
    );
  const listo =
    alcance.tipo_alcance === "GLOBAL" ||
    Boolean(
      alcance.empresa_id &&
      (alcance.tipo_alcance !== "SUCURSAL" || alcance.sucursal_id),
    );
  return listo ? (
    <CatalogoRoles
      key={JSON.stringify(alcance)}
      alcance={alcance}
      valor={valor}
      cambiar={cambiar}
      error={error}
      altaUsuario={altaUsuario}
    />
  ) : (
    <p className="ayuda-form">
      Completa el alcance para consultar los roles que puedes conceder.
    </p>
  );
}
function CatalogoRoles({
  alcance,
  valor,
  cambiar,
  error,
  altaUsuario,
}: {
  alcance: Alcance;
  valor: string;
  cambiar: (rol: string) => void;
  error: unknown;
  altaUsuario: boolean;
}) {
  const { perfil } = useAuth();
  const filtros = payloadAlcance(alcance);
  const ruta = `/api/v1/usuarios/roles-asignables/${consulta({ tipo_alcance: filtros.tipo_alcance, empresa_id: filtros.empresa_id ?? "", sucursal_id: filtros.sucursal_id ?? "" })}`;
  const catalogo = useConsulta(
    async (signal) =>
      parsear(rolesAsignablesSchema, await api.solicitar(ruta, { signal })),
    ruta,
  );
  const compatibilidad = {
    GLOBAL: "permite_alcance_global",
    EMPRESA: "permite_alcance_empresa",
    SUCURSAL: "permite_alcance_sucursal",
  } as const;
  const roles =
    catalogo.datos?.resultados.filter(
      (rol) =>
        rol[compatibilidad[alcance.tipo_alcance]] &&
        puedeDelegarRol(perfil, rol.codigo) &&
        (alcance.tipo_alcance === "SUCURSAL" ||
          !requiereSucursal(rol.codigo)) &&
        (!altaUsuario ||
          !esRolMotorista(rol.codigo) ||
          puedeCompletarPerfilMotorista(perfil)),
    ) ?? [];
  return catalogo.cargando ? (
    <Cargando texto="Consultando roles delegables…" />
  ) : catalogo.error ? (
    <ErrorVista error={catalogo.error} reintentar={catalogo.recargar} />
  ) : roles.length ? (
    <label className="campo-form" htmlFor="rol_codigo">
      Rol autorizado
      <select
        id="rol_codigo"
        value={valor}
        onChange={(event) => cambiar(event.target.value)}
        required
        aria-describedby="rol_codigo-error"
      >
        <option value="">Selecciona un rol</option>
        {roles.map((rol) => (
          <option key={rol.codigo} value={rol.codigo}>
            {rol.codigo === "REPARTIDOR_CORPORATIVO"
              ? "Motorista Corporate"
              : rol.codigo === "REPARTIDOR_RED"
                ? "Motorista Network"
                : rol.nombre}
          </option>
        ))}
      </select>
      <ErrorCampo campo="rol_codigo" error={error} />
    </label>
  ) : (
    <Vacio
      titulo="Sin roles delegables"
      texto="Tu cuenta no tiene roles que pueda conceder en este alcance."
    />
  );
}
export function NuevoUsuario() {
  const { perfil } = useAuth();
  const navegar = useNavigate();
  const operacion = useOperacion();
  const puedeCrear = puedeCrearCuenta(perfil);
  const puedeCompletar = puedeCompletarPerfilMotorista(perfil);
  const [alcance, setAlcance] = useAlcance(
    !perfil?.empresa && puedeDelegarGlobal(perfil)
      ? { tipo_alcance: "GLOBAL" }
      : undefined,
  );
  const [rol, setRol] = useState("");
  const red = rol === "REPARTIDOR_RED" || puedeElegirEmpresa(perfil);
  const eligeEmpresaMotorista = puedeElegirEmpresaMotoristas(perfil);
  const [empresaPerfil, setEmpresaPerfil] = useState("");
  const [modo, setModo] = useState<"nueva" | "existente">("nueva");
  const [usuario, setUsuario] = useState("");
  const [mensaje, setMensaje] = useState<{
    texto: string;
    motoristaId?: string;
  } | null>(null);
  const [revision, setRevision] = useState(0);
  const aviso = useRef<HTMLDivElement>(null);
  const existente = !puedeCrear || (puedeCompletar && modo === "existente");
  const altaConPerfil = !existente && esRolMotorista(rol);
  const muestraPerfilMotorista = existente || altaConPerfil;
  const empresa = existente
    ? (perfil?.empresa?.id ?? empresaPerfil)
    : alcance.empresa_id;
  const necesitaEmpresa = existente && eligeEmpresaMotorista && !empresa;
  const campoCuenta = (campo: string) =>
    altaConPerfil ? `usuario.${campo}` : campo;
  const accesoUsuarios = perfil?.permisos.includes("usuario.ver");
  const volver = accesoUsuarios ? "/usuarios" : "/administracion";

  useEffect(() => {
    if (mensaje) aviso.current?.focus();
  }, [mensaje, revision]);

  if (!puedeCrear && !puedeCompletar)
    return (
      <Panel titulo="Permisos insuficientes">
        <Vacio
          titulo="No tienes acceso a este módulo"
          texto="Solicita a un administrador que revise tus permisos y su alcance."
        />
      </Panel>
    );

  function limpiarErrorCampos() {
    if (operacion.error instanceof ApiError && operacion.error.status === 400)
      operacion.setError(null);
  }

  function guardarMensaje(texto: string, motoristaId?: string) {
    setMensaje({ texto, motoristaId });
    setRol("");
    setUsuario("");
    setRevision((r) => r + 1);
  }

  function guardarMensajeMotorista(motorista: Motorista, texto: string) {
    const moto = motorista.vehiculo;
    const siguientePaso = !moto
      ? "La motocicleta se puede registrar más adelante en Motoristas."
      : !moto.placa
        ? "La moto quedó pendiente de placa. Puedes completarla en Motoristas."
        : "";
    guardarMensaje(
      siguientePaso ? `${texto} ${siguientePaso}` : texto,
      !moto?.placa && perfil?.permisos.includes("repartidor.ver")
        ? motorista.id
        : undefined,
    );
  }

  return (
    <>
      <Link to={volver} className="enlace-volver">
        {accesoUsuarios ? "Volver a usuarios" : "Volver a Administración"}
      </Link>
      <Cabecera
        titulo="Crear usuario"
        texto={
          puedeCrear
            ? "Elige el rol de la cuenta y completa sus datos."
            : "Completa el perfil operativo de una cuenta de motorista existente."
        }
      />
      <Formulario
        key={revision}
        titulo="Datos de la cuenta"
        operacion={operacion}
        textoGuardar={existente ? "Completar perfil" : "Crear usuario"}
        cancelar={() => navegar(volver)}
        camposIds={idsAltaMotorista}
        aviso={
          mensaje && (
            <div ref={aviso} tabIndex={-1}>
              <Exito>
                <span>
                  {mensaje.texto}
                  {mensaje.motoristaId && (
                    <>
                      {" "}
                      <Link
                        className="enlace-exito"
                        to={`/motoristas?perfil=${encodeURIComponent(mensaje.motoristaId)}`}
                      >
                        Ver motorista
                      </Link>
                    </>
                  )}
                </span>
              </Exito>
            </div>
          )
        }
        enviar={async (datos) => {
          setMensaje(null);
          if (existente) {
            const motorista = await crearPerfilMotorista(datos, red, empresa, {
              usuario_id: usuario,
            });
            guardarMensajeMotorista(motorista, "Perfil de motorista creado.");
            return;
          }

          validarContexto(alcance, rol, perfil);
          const texto = (campo: string) =>
            String(datos.get(campoCuenta(campo)) ?? "");
          const contrasena = texto("contrasena_temporal");
          if (contrasena !== datos.get("confirmacion"))
            throw new ApiError(400, {
              confirmacion: ["Las contraseñas no coinciden."],
            });
          const cuenta = {
            correo: texto("correo").trim(),
            nombres: texto("nombres").trim(),
            apellidos: texto("apellidos").trim(),
            telefono: texto("telefono").trim() || null,
            contrasena_temporal: contrasena,
          };
          if (altaConPerfil) {
            if (!puedeCompletar)
              throw new ApiError(403, {
                detail:
                  "Tu cuenta necesita permiso para crear el perfil de motorista.",
              });
            if (alcance.tipo_alcance !== (red ? "GLOBAL" : "EMPRESA"))
              throw new ApiError(400, {
                tipo_alcance: [
                  "Selecciona el alcance operativo del motorista.",
                ],
              });
            const motorista = await crearPerfilMotorista(datos, red, empresa, {
              usuario: cuenta,
            });
            guardarMensajeMotorista(
              motorista,
              "Cuenta y perfil de motorista creados.",
            );
            return;
          }

          parsear(
            usuarioSchema,
            await api.solicitar("/api/v1/usuarios/", {
              method: "POST",
              body: JSON.stringify({
                ...cuenta,
                rol_codigo: rol,
                ...payloadAlcance(alcance),
              }),
            }),
          );
          guardarMensaje("Usuario creado con su primer rol.");
        }}
      >
        {puedeCrear && puedeCompletar && (
          <label
            className="campo-form tipo-alta-usuario"
            htmlFor="tipo-alta-usuario"
          >
            Tipo de alta
            <select
              id="tipo-alta-usuario"
              value={modo}
              onChange={(e) => {
                setModo(e.target.value === "existente" ? "existente" : "nueva");
                limpiarErrorCampos();
              }}
            >
              <option value="nueva">Nueva cuenta</option>
              <option value="existente">
                Completar perfil de motorista existente
              </option>
            </select>
          </label>
        )}
        {!existente && (
          <div className="subform alcance-alta-usuario">
            <h3>Primer rol y alcance</h3>
            <AlcanceCampos
              valor={alcance}
              catalogoCorporativo={eligeEmpresaMotorista}
              cambiar={(valor) => {
                setAlcance(valor);
                setRol("");
                limpiarErrorCampos();
              }}
              error={operacion.error}
            />
            <RolesAsignables
              alcance={alcance}
              valor={rol}
              altaUsuario
              cambiar={(codigo) => {
                setRol(codigo);
                limpiarErrorCampos();
              }}
              error={operacion.error}
            />
            {!rol && alcance.tipo_alcance !== "SUCURSAL" && (
              <p className="ayuda-form">
                Para crear un solicitante, elige Sucursal en Alcance.
              </p>
            )}
          </div>
        )}
        {existente && eligeEmpresaMotorista && (
          <EmpresaCampo
            valor={empresa}
            catalogoCorporativo
            cambiar={(id) => {
              setEmpresaPerfil(id);
              setUsuario("");
              limpiarErrorCampos();
            }}
            error={operacion.error}
          />
        )}
        {muestraPerfilMotorista && !necesitaEmpresa && (
          <CoberturaAltaMotorista
            key={`${modo}:${empresa}:${red}`}
            empresa={empresa}
            red={red}
            error={operacion.error}
          />
        )}
        {existente ? (
          !necesitaEmpresa && (
            <CuentaMotoristaExistente
              empresa={empresa}
              usuario={usuario}
              cambiar={setUsuario}
              error={operacion.error}
            />
          )
        ) : (
          <div className="form-grid datos-cuenta-alta">
            <Campo
              id="correo"
              nombre={campoCuenta("correo")}
              etiqueta="Correo electrónico"
              type="email"
              autoComplete="email"
              maxLength={254}
              required
              error={operacion.error}
            />
            <Campo
              id="nombres"
              nombre={campoCuenta("nombres")}
              etiqueta="Nombres"
              autoComplete="given-name"
              maxLength={150}
              required
              error={operacion.error}
            />
            <Campo
              id="apellidos"
              nombre={campoCuenta("apellidos")}
              etiqueta="Apellidos"
              autoComplete="family-name"
              maxLength={150}
              required
              error={operacion.error}
            />
            <Campo
              id="telefono"
              nombre={campoCuenta("telefono")}
              etiqueta="Teléfono (opcional)"
              type="tel"
              autoComplete="tel"
              maxLength={32}
              error={operacion.error}
            />
            <Password
              id="contrasena_temporal"
              nombre={campoCuenta("contrasena_temporal")}
              error={operacion.error}
            />
            <Password
              nombre="confirmacion"
              etiqueta="Confirmar contraseña temporal"
              error={operacion.error}
            />
          </div>
        )}
        {muestraPerfilMotorista && !necesitaEmpresa && (
          <MotocicletaAltaMotorista
            key={`moto:${modo}:${empresa}:${red}`}
            error={operacion.error}
          />
        )}
      </Formulario>
    </>
  );
}
export function AsignarRol({
  usuarioId,
  empresaId,
  sucursalId,
  cerrar,
  guardado,
}: {
  usuarioId: string;
  empresaId: string | null;
  sucursalId: string | null;
  cerrar: () => void;
  guardado: () => void;
}) {
  const { perfil } = useAuth();
  const [alcance, setAlcance] = useAlcance({
    tipo_alcance: sucursalId
      ? "SUCURSAL"
      : empresaId || !puedeDelegarGlobal(perfil)
        ? "EMPRESA"
        : "GLOBAL",
    empresa_id: empresaId ?? "",
    sucursal_id: sucursalId ?? "",
  });
  const [rol, setRol] = useState("");
  const operacion = useOperacion();
  return (
    <Formulario
      titulo="Asignar rol"
      operacion={operacion}
      cancelar={cerrar}
      textoGuardar="Asignar rol"
      enviar={async () => {
        validarContexto(alcance, rol, perfil);
        await api.solicitar(
          `/api/v1/usuarios/${encodeURIComponent(usuarioId)}/roles/`,
          {
            method: "POST",
            body: JSON.stringify({
              rol_codigo: rol,
              ...payloadAlcance(alcance),
            }),
          },
        );
        guardado();
      }}
    >
      <AlcanceCampos
        valor={alcance}
        cambiar={(v) => {
          setAlcance(v);
          setRol("");
        }}
        error={operacion.error}
      />
      <RolesAsignables
        alcance={alcance}
        valor={rol}
        cambiar={setRol}
        error={operacion.error}
      />
    </Formulario>
  );
}
export function RestablecerContrasena({
  usuarioId,
  nombre,
  cerrar,
  guardado,
}: {
  usuarioId: string;
  nombre: string;
  cerrar: () => void;
  guardado: (mensaje: string) => void;
}) {
  const { perfil } = useAuth();
  const navegar = useNavigate();
  const operacion = useOperacion();
  return (
    <Formulario
      titulo={
        perfil?.usuario.id === usuarioId
          ? "Cambiar mi contraseña"
          : `Restablecer contraseña de ${nombre}`
      }
      operacion={operacion}
      cancelar={cerrar}
      textoGuardar="Confirmar nueva contraseña"
      aviso={
        <p className="aviso">
          El restablecimiento cerrará todas las sesiones de esta cuenta. El
          usuario deberá ingresar con la contraseña temporal y elegir una
          definitiva.
        </p>
      }
      enviar={async (datos) => {
        if (datos.get("contrasena_temporal") !== datos.get("confirmacion"))
          throw new ApiError(400, {
            confirmacion: ["Las contraseñas no coinciden."],
          });
        const notificar = datos.has("notificar_por_correo");
        const respuesta = await api.solicitar(
          `/api/v1/usuarios/${encodeURIComponent(usuarioId)}/restablecer-contrasena/`,
          {
            method: "POST",
            body: JSON.stringify({
              contrasena_temporal: String(datos.get("contrasena_temporal")),
              ...(notificar ? { notificar_por_correo: true } : {}),
            }),
          },
        );
        let mensaje =
          "Contraseña restablecida. Las sesiones anteriores fueron revocadas.";
        if (notificar) {
          const aviso = avisoRestablecimientoSchema.safeParse(respuesta);
          mensaje += !aviso.success
            ? " No se pudo confirmar el envío del aviso por correo."
            : aviso.data.email_sent
              ? " El servidor de correo aceptó el aviso."
              : " No se pudo enviar el aviso por correo.";
        }
        if (perfil?.usuario.id === usuarioId) {
          api.limpiar();
          navegar("/iniciar-sesion", {
            replace: true,
            state: { mensajeContrasena: mensaje },
          });
        } else {
          guardado(mensaje);
        }
      }}
    >
      <div className="form-grid">
        <Password etiqueta="Nueva contraseña" error={operacion.error} />
        <Password
          nombre="confirmacion"
          etiqueta="Confirmar nueva contraseña"
          error={operacion.error}
        />
      </div>
      <label className="confirmacion">
        <input type="checkbox" name="notificar_por_correo" />
        <span>Notificar por correo electrónico</span>
      </label>
    </Formulario>
  );
}
function CambiarContrasenaPropia({
  operacion,
  cerrar,
}: {
  operacion: ReturnType<typeof useOperacion>;
  cerrar: () => void;
}) {
  return (
    <Formulario
      titulo="Cambiar mi contraseña"
      operacion={operacion}
      cancelar={cerrar}
      textoGuardar="Confirmar nueva contraseña"
      aviso={
        <p className="ayuda-form">
          Al guardar el cambio, se cerrarán todas tus sesiones. Ingresa de nuevo
          con la nueva contraseña.
        </p>
      }
      enviar={async (datos) => {
        const actual = String(datos.get("contrasena_actual"));
        const nueva = String(datos.get("contrasena_nueva"));
        if (nueva !== datos.get("confirmacion")) {
          throw new ApiError(400, {
            confirmacion: ["Las contraseñas no coinciden."],
          });
        }
        if (actual === nueva) {
          throw new ApiError(400, {
            contrasena_nueva: ["Elige una contraseña distinta de la actual."],
          });
        }
        try {
          await api.cambiarContrasena(actual, nueva);
        } catch (error) {
          if (error instanceof ApiError && error.status === 404) {
            throw new ApiError(404, {
              detail:
                "El cambio de contraseña no está disponible en VitaGo. Si tu empresa usa un proveedor de identidad, cambia la contraseña allí.",
            });
          }
          throw error;
        }
      }}
    >
      <Password
        nombre="contrasena_actual"
        etiqueta="Contraseña actual"
        autoComplete="current-password"
        error={operacion.error}
      />
      <div className="form-grid separacion-panel">
        <Password
          nombre="contrasena_nueva"
          etiqueta="Nueva contraseña"
          error={operacion.error}
        />
        <Password
          nombre="confirmacion"
          etiqueta="Confirmar nueva contraseña"
          error={operacion.error}
        />
      </div>
    </Formulario>
  );
}
export function MiCuenta() {
  const { perfil } = useAuth();
  const [cambiar, setCambiar] = useState(false);
  const operacion = useOperacion();
  const operacionCambio = useOperacion();
  if (!perfil) return null;
  return (
    <>
      <Cabecera
        titulo="Mi cuenta"
        texto="Perfil, contraseña y seguridad de tus sesiones."
      />
      <Panel titulo="Información de acceso">
        <dl className="datos-detalle">
          <div>
            <dt>Nombre</dt>
            <dd>
              {perfil.usuario.nombres} {perfil.usuario.apellidos}
            </dd>
          </div>
          <div>
            <dt>Correo electrónico</dt>
            <dd>{perfil.usuario.correo}</dd>
          </div>
          <div>
            <dt>Empresa</dt>
            <dd>{perfil.empresa?.nombre ?? "Alcance según tus roles"}</dd>
          </div>
          <div>
            <dt>Roles vigentes</dt>
            <dd>
              {perfil.roles.map((r) => r.nombre).join(", ") ||
                "Sin roles asignados"}
            </dd>
          </div>
        </dl>
      </Panel>
      {cambiar ? (
        <CambiarContrasenaPropia
          operacion={operacionCambio}
          cerrar={() => {
            const error = operacionCambio.error;
            if (!(error instanceof ApiError && error.status === 429)) {
              operacionCambio.setError(null);
            }
            setCambiar(false);
          }}
        />
      ) : (
        <button
          className="boton primario separacion-panel"
          onClick={() => setCambiar(true)}
        >
          Cambiar mi contraseña
        </button>
      )}
      <Formulario
        titulo="Cerrar todas mis sesiones"
        operacion={operacion}
        textoGuardar="Cerrar todas las sesiones"
        aviso={
          <p className="ayuda-form">
            Cierra esta sesión y las demás sesiones abiertas de tu cuenta.
          </p>
        }
        enviar={async () => {
          await api.solicitar(
            "/api/v1/autenticacion/cerrar-todas-las-sesiones/",
            { method: "POST" },
          );
          await api.limpiar();
        }}
      >
        <label className="confirmacion">
          <input type="checkbox" required />
          Confirmo que quiero cerrar todas mis sesiones.
        </label>
      </Formulario>
    </>
  );
}
