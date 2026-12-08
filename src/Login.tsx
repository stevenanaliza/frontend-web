import { useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  ShieldCheck,
  LoaderCircle,
} from "lucide-react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { useAuth } from "./auth";
import { api, ApiError, configuracionError } from "./api";
import marcaCorporate from "./assets/marca-corporate.webp";
import { Campo, ErroresFormulario } from "./admin-comunes";
import { ErrorCampo, idErrorCampo } from "./componentes";
import { Password, useOperacion } from "./formularios";
import { rutaInicial } from "./permisos";
import { useEsperaReintento } from "./useEsperaReintento";
import { rutaRecuperarContrasena } from "./enlace-recuperacion";

export function Marca({ grande = false }: { grande?: boolean }) {
  return (
    <div className={`marca ${grande ? "grande" : ""}`}>
      <img src={marcaCorporate} alt="" width="42" height="42" />
      <div>
        <span>
          Vita<span className="marca-go">Go</span>
        </span>
        <small>CORPORATE</small>
      </div>
    </div>
  );
}
export function MarcoAcceso({
  titulo,
  descripcion,
  children,
}: {
  titulo: string;
  descripcion: string;
  children: ReactNode;
}) {
  return (
    <main className="login">
      <section className="login-presentacion">
        <Marca grande />
        <div className="login-mensaje">
          <h1>
            Cada traslado,
            <br />
            con su historia completa.
          </h1>
          <p>
            Crea solicitudes y consulta cada traslado desde tu cuenta de VitaGo
            Corporate.
          </p>
          <div className="login-grafico" aria-hidden="true">
            <div className="linea-ruta" />
            <span className="nodo uno" />
            <span className="nodo dos" />
            <span className="nodo tres" />
            <div className="ruta-texto">
              Origen <ArrowRight size={18} /> Recolección{" "}
              <ArrowRight size={18} /> Entrega
            </div>
          </div>
        </div>
        <div className="login-pie">
          <ShieldCheck size={18} aria-hidden="true" />
          Acceso para equipos y administración · VitaGo Corporate
        </div>
      </section>
      <section className="login-formulario">
        <div className="form-contenedor">
          <div className="icono-login">
            <LockKeyhole size={24} aria-hidden="true" />
          </div>
          <h2>{titulo}</h2>
          <p className="muted">{descripcion}</p>
          {!api.configurado && (
            <div className="aviso" role="status">
              <strong>Configuración pendiente</strong>
              <p>
                {configuracionError() ||
                  "Falta la dirección del backend Corporate."}{" "}
                Configura <code>VITE_API_URL</code> en el archivo{" "}
                <code>.env.local</code> y reinicia el panel.
              </p>
            </div>
          )}
          {children}
        </div>
        <small className="login-copyright">
          VitaGo Corporate · Administración web
        </small>
      </section>
    </main>
  );
}

export function Login() {
  const { perfil, iniciar } = useAuth();
  const { state } = useLocation();
  const { error, ocupado, ejecutar, setError } = useOperacion();
  const espera = useEsperaReintento(error);
  const [mostrar, setMostrar] = useState(false);
  const [correoCambio, setCorreoCambio] = useState("");
  const [requiereCambio, setRequiereCambio] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const mensajeAcceso = mensaje || state?.mensajeContrasena;
  const bloqueado = ocupado || espera > 0 || !api.configurado;
  if (perfil) return <Navigate to={rutaInicial(perfil)} replace />;
  function enviar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (bloqueado) return;
    const campos = new FormData(event.currentTarget);
    const correo = String(campos.get("correo")).trim();
    const contrasena = String(campos.get("contrasena"));
    void ejecutar(async () => {
      try {
        await iniciar(correo, contrasena);
      } catch (fallo) {
        if (
          fallo instanceof ApiError &&
          fallo.status === 403 &&
          fallo.campos.codigo === "cambio_contrasena_obligatorio"
        ) {
          setCorreoCambio(correo);
          setRequiereCambio(true);
          setMostrar(false);
          return;
        }
        throw fallo;
      }
    });
  }
  function cambiarInicial(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (bloqueado) return;
    const campos = new FormData(event.currentTarget);
    const temporal = String(campos.get("contrasena"));
    const nueva = String(campos.get("contrasena_nueva"));
    void ejecutar(async () => {
      if (nueva !== campos.get("confirmacion")) {
        throw new ApiError(400, {
          confirmacion: ["Las contraseñas no coinciden."],
        });
      }
      if (temporal === nueva) {
        throw new ApiError(400, {
          contrasena_nueva: ["Elige una contraseña distinta de la temporal."],
        });
      }
      try {
        await api.cambiarContrasenaInicial(correoCambio, temporal, nueva);
      } catch (fallo) {
        if (fallo instanceof ApiError && fallo.status === 404) {
          throw new ApiError(404, {
            detail: "El cambio inicial de contraseña no está disponible.",
          });
        }
        throw fallo;
      }
      setMensaje(
        "Tu contraseña se actualizó. Inicia sesión con la nueva contraseña.",
      );
      setRequiereCambio(false);
    });
  }
  if (requiereCambio)
    return (
      <MarcoAcceso
        titulo="Cambia tu contraseña temporal"
        descripcion="Vuelve a ingresar la contraseña temporal y elige la que usarás para iniciar sesión."
      >
        <form onSubmit={cambiarInicial}>
          <ErroresFormulario error={error} />
          <fieldset className="campos-operacion" disabled={ocupado}>
            <Campo
              nombre="correo"
              etiqueta="Correo electrónico"
              type="email"
              autoComplete="username"
              value={correoCambio}
              error={error}
              readOnly
            />
            <Password
              nombre="contrasena"
              autoComplete="current-password"
              error={error}
            />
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
          </fieldset>
          <button className="boton primario login-enviar" disabled={bloqueado}>
            {ocupado
              ? "Guardando…"
              : espera
                ? `Intenta de nuevo en ${espera} s`
                : "Guardar nueva contraseña"}
          </button>
        </form>
        <button
          type="button"
          className="boton texto enlace-acceso"
          disabled={ocupado}
          onClick={() => {
            if (!espera) setError(null);
            setRequiereCambio(false);
          }}
        >
          Volver al inicio de sesión
        </button>
      </MarcoAcceso>
    );
  return (
    <MarcoAcceso
      titulo="Inicia sesión"
      descripcion="Ingresa con tu cuenta de VitaGo Corporate."
    >
      {typeof mensajeAcceso === "string" && mensajeAcceso && (
        <div className="exito" role="status">
          {mensajeAcceso}
        </div>
      )}
      <form onSubmit={enviar}>
        <ErroresFormulario error={error} />
        <label htmlFor="correo">Correo electrónico</label>
        <input
          id="correo"
          name="correo"
          type="email"
          autoComplete="username"
          maxLength={254}
          placeholder="nombre@empresa.com"
          defaultValue={correoCambio}
          required
          aria-describedby={idErrorCampo(error, "correo")}
          aria-invalid={Boolean(idErrorCampo(error, "correo")) || undefined}
        />
        <ErrorCampo error={error} campo="correo" />
        <label htmlFor="contrasena">Contraseña</label>
        <div className="campo-password">
          <input
            id="contrasena"
            name="contrasena"
            type={mostrar ? "text" : "password"}
            autoComplete="current-password"
            maxLength={128}
            required
            aria-describedby={idErrorCampo(error, "contrasena")}
            aria-invalid={
              Boolean(idErrorCampo(error, "contrasena")) || undefined
            }
          />
          <button
            type="button"
            aria-label={mostrar ? "Ocultar contraseña" : "Mostrar contraseña"}
            onClick={() => setMostrar(!mostrar)}
          >
            {mostrar ? <EyeOff size={19} /> : <Eye size={19} />}
          </button>
        </div>
        <ErrorCampo error={error} campo="contrasena" />
        <button className="boton primario login-enviar" disabled={bloqueado}>
          {ocupado ? (
            <LoaderCircle className="girar" size={18} aria-hidden="true" />
          ) : null}
          {ocupado
            ? "Verificando acceso…"
            : espera
              ? `Intenta de nuevo en ${espera} s`
              : "Entrar al panel"}
          {!ocupado && !espera && <ArrowRight size={18} aria-hidden="true" />}
        </button>
      </form>
      <Link className="enlace-acceso" to={rutaRecuperarContrasena}>
        ¿Olvidaste tu contraseña?
      </Link>
      <p className="nota-acceso">
        <ShieldCheck size={16} aria-hidden="true" />
        El acceso requiere permisos administrativos vigentes.
      </p>
    </MarcoAcceso>
  );
}
