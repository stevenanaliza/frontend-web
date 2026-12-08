import { useEffect, useState, type ReactNode, type RefObject } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Campo, ErroresFormulario } from "./admin-comunes";
import { api, ApiError } from "./api";
import {
  rutaRecuperarContrasena,
  type EnlaceRecuperacion,
} from "./enlace-recuperacion";
import { Exito, Password, useOperacion } from "./formularios";
import { MarcoAcceso } from "./Login";
import { useEsperaReintento } from "./useEsperaReintento";

function FormularioRecuperacion({
  enviar,
  accion,
  children,
}: {
  enviar: (datos: FormData) => Promise<void>;
  accion: string;
  children: (error: unknown) => ReactNode;
}) {
  const operacion = useOperacion();
  const espera = useEsperaReintento(operacion.error);
  return (
    <form
      onSubmit={(evento) => {
        evento.preventDefault();
        if (espera || !api.configurado) return;
        const datos = new FormData(evento.currentTarget);
        void operacion.ejecutar(async () => {
          try {
            await enviar(datos);
          } catch (error) {
            if (error instanceof ApiError && error.status === 404) {
              throw new ApiError(404, {
                detail:
                  "La recuperación de contraseña por correo no está disponible.",
              });
            }
            throw error;
          }
        });
      }}
    >
      <ErroresFormulario error={operacion.error} />
      <fieldset className="campos-operacion" disabled={operacion.ocupado}>
        {children(operacion.error)}
      </fieldset>
      <button
        className="boton primario login-enviar"
        disabled={operacion.ocupado || espera > 0 || !api.configurado}
      >
        {operacion.ocupado
          ? "Procesando…"
          : espera
            ? `Intenta de nuevo en ${espera} s`
            : accion}
      </button>
    </form>
  );
}

export function SolicitarRecuperacion() {
  const [mensaje, setMensaje] = useState("");
  return (
    <MarcoAcceso
      titulo="Recuperar contraseña"
      descripcion="Ingresa el correo que usas para acceder a VitaGo Corporate."
    >
      {mensaje ? (
        <Exito>{mensaje}</Exito>
      ) : (
        <FormularioRecuperacion
          accion="Solicitar enlace"
          enviar={async (datos) => {
            const { detail } = await api.solicitarRecuperacion(
              String(datos.get("correo")).trim(),
            );
            setMensaje(detail);
          }}
        >
          {(error) => (
            <Campo
              nombre="correo"
              etiqueta="Correo electrónico"
              type="email"
              autoComplete="email"
              maxLength={254}
              required
              error={error}
            />
          )}
        </FormularioRecuperacion>
      )}
      <Link className="enlace-acceso" to="/iniciar-sesion">
        Volver al inicio de sesión
      </Link>
    </MarcoAcceso>
  );
}

export function ConfirmarRecuperacion({
  entrada,
}: {
  entrada: RefObject<EnlaceRecuperacion | null>;
}) {
  const [enlace, setEnlace] = useState(() => entrada.current);
  const navegar = useNavigate();
  useEffect(() => {
    entrada.current = null;
  }, [entrada]);

  return (
    <MarcoAcceso
      titulo="Crea una nueva contraseña"
      descripcion="Elige la contraseña que usarás para iniciar sesión en VitaGo Corporate."
    >
      {enlace ? (
        <FormularioRecuperacion
          accion="Guardar nueva contraseña"
          enviar={async (datos) => {
            const nueva = String(datos.get("contrasena_nueva"));
            if (nueva !== datos.get("confirmacion"))
              throw new ApiError(400, {
                confirmacion: ["Las contraseñas no coinciden."],
              });
            try {
              await api.confirmarRecuperacion(enlace, nueva);
            } catch (error) {
              if (
                error instanceof ApiError &&
                error.status === 400 &&
                (error.campos.token || error.campos.usuario_id)
              ) {
                setEnlace(null);
                return;
              }
              throw error;
            }
            setEnlace(null);
            navegar("/iniciar-sesion", {
              replace: true,
              state: {
                mensajeContrasena:
                  "Tu contraseña se actualizó. Inicia sesión con tu nueva contraseña.",
              },
            });
          }}
        >
          {(error) => (
            <>
              <Password
                nombre="contrasena_nueva"
                etiqueta="Nueva contraseña"
                error={error}
              />
              <Password
                nombre="confirmacion"
                etiqueta="Confirmar nueva contraseña"
                error={error}
              />
            </>
          )}
        </FormularioRecuperacion>
      ) : (
        <p className="aviso" role="alert">
          Este enlace no es válido, venció o ya se usó.
        </p>
      )}
      {enlace ? (
        <Link className="enlace-acceso" to="/iniciar-sesion">
          Volver al inicio de sesión
        </Link>
      ) : (
        <Link className="enlace-acceso" to={rutaRecuperarContrasena} replace>
          Solicitar otro enlace
        </Link>
      )}
    </MarcoAcceso>
  );
}
