import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, RefreshCw } from "lucide-react";
import { api, ApiError, parsear } from "./api";
import {
  Cargando,
  ErrorVista,
  Etiqueta,
  Panel,
  Paginacion,
  useConsulta,
} from "./componentes";
import { paginaSchema } from "./contratos";
import { horaInicioAlmuerzo } from "./almuerzos";
import {
  conteoNotificacionesSchema,
  DEMORA_ASIGNACION,
  DESVIACION_RUTA,
  notificacionSchema,
  rutaAviso,
  sinAvisosDuplicados,
} from "./notificaciones";
import { useAuth } from "./auth";
import "./avisos.css";

export function AvisosMonitoreo({
  actualizado,
  volver,
}: {
  actualizado?: number;
  volver?: string;
}) {
  const { perfil } = useAuth();
  const [pagina, setPagina] = useState(1);
  const [marcando, setMarcando] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [mensaje, setMensaje] = useState("");
  const [abierto, setAbierto] = useState(false);
  const control = useRef<AbortController | null>(null);
  useEffect(() => () => control.current?.abort(), []);
  const consulta = useConsulta(
    async (signal) => {
      const [lista, conteo] = await Promise.all([
        api.solicitar(
          `/api/v1/notificaciones/?pagina=${pagina}&tamano_pagina=20`,
          { signal },
        ),
        api.solicitar("/api/v1/notificaciones/conteo-no-leidas/", { signal }),
      ]);
      return {
        lista: parsear(paginaSchema(notificacionSchema), lista),
        conteo: parsear(conteoNotificacionesSchema, conteo),
      };
    },
    `avisos:${perfil?.usuario.id}:${pagina}:${actualizado ?? 0}`,
  );
  const recargar = useRef(consulta.recargar);
  recargar.current = consulta.recargar;
  useEffect(() => {
    const actualizar = () => {
      if (document.visibilityState !== "hidden") recargar.current();
    };
    window.addEventListener("online", actualizar);
    window.addEventListener("focus", actualizar);
    return () => {
      window.removeEventListener("online", actualizar);
      window.removeEventListener("focus", actualizar);
    };
  }, []);
  async function marcar(id: string) {
    if (control.current) return;
    const controller = new AbortController();
    control.current = controller;
    setMarcando(id);
    setError(null);
    setMensaje("");
    try {
      parsear(
        notificacionSchema,
        await api.solicitar(`/api/v1/notificaciones/${id}/marcar-leida/`, {
          method: "POST",
          signal: controller.signal,
        }),
      );
      if (!controller.signal.aborted) consulta.recargar();
    } catch (fallo) {
      if (!controller.signal.aborted) {
        if (fallo instanceof ApiError && fallo.status === 404) {
          setMensaje("El aviso ya no está disponible. Se actualizó la lista.");
          consulta.recargar();
        } else setError(fallo);
      }
    } finally {
      if (!controller.signal.aborted) {
        control.current = null;
        setMarcando(null);
      }
    }
  }
  const lista = consulta.datos?.lista;
  const avisos = sinAvisosDuplicados(lista?.resultados ?? []);
  const enSolicitudes = volver !== undefined;
  return (
    <Panel
      titulo={enSolicitudes ? "Avisos de operación" : "Desvíos y avisos"}
      className="monitor-avisos"
      extra={
        <button
          className="boton secundario"
          onClick={consulta.recargar}
          disabled={consulta.cargando || Boolean(marcando)}
        >
          <RefreshCw size={16} aria-hidden="true" />
          Actualizar avisos
        </button>
      }
    >
      <p className="ayuda-form">
        <Bell size={16} aria-hidden="true" /> Avisos propios del día operativo
        del servidor.
        {!enSolicitudes && " Un aviso de desvío no confirma que siga activo."}
      </p>
      {consulta.datos && (
        <p className="ayuda-form" role="status">
          {consulta.datos.conteo.conteo_no_leidas} sin leer
        </p>
      )}
      {error != null && <ErrorVista error={error} />}
      {mensaje && <p role="status">{mensaje}</p>}
      {consulta.cargando ? (
        <Cargando texto="Consultando avisos…" />
      ) : consulta.error ? (
        <ErrorVista error={consulta.error} reintentar={consulta.recargar} />
      ) : (
        lista && (
          <details
            className="monitor-detalle-avisos"
            open={abierto}
            onToggle={(e) => {
              const valor = e.currentTarget.open;
              if (valor !== abierto) {
                setAbierto(valor);
                if (valor) consulta.recargar();
              }
            }}
          >
            <summary>
              Ver avisos ({lista.conteo})
              {!enSolicitudes && (
                <>
                  {" "}
                  · Desvíos en esta página:{" "}
                  {avisos.filter((a) => a.tipo === DESVIACION_RUTA).length}
                </>
              )}
            </summary>
            {!lista.resultados.length ? (
              <p className="ayuda-form">Sin avisos para esta página.</p>
            ) : (
              <ul className="monitor-lista-avisos">
                {avisos.map((aviso) => {
                  const ruta = rutaAviso(aviso);
                  const operativo =
                    aviso.tipo === DESVIACION_RUTA ||
                    aviso.tipo === DEMORA_ASIGNACION;
                  return (
                    <li
                      key={aviso.id}
                      className={operativo ? "aviso-operativo" : ""}
                    >
                      <div>
                        <strong>{aviso.titulo}</strong>{" "}
                        <Etiqueta tono={operativo ? "ambar" : "gris"}>
                          {aviso.tipo === DESVIACION_RUTA
                            ? "Desvío reportado"
                            : aviso.tipo === DEMORA_ASIGNACION
                              ? "Demora de asignación"
                              : "Aviso"}
                        </Etiqueta>
                      </div>
                      <p>{aviso.mensaje}</p>
                      <time dateTime={aviso.creado_en}>
                        {horaInicioAlmuerzo(aviso.creado_en)}
                      </time>
                      <div className="monitor-acciones-aviso">
                        {ruta && perfil?.permisos.includes("solicitud.ver") && (
                          <Link
                            to={ruta}
                            state={enSolicitudes ? { volver } : undefined}
                          >
                            Ver solicitud
                          </Link>
                        )}
                        {aviso.leida ? (
                          <span>Leído</span>
                        ) : (
                          <button
                            className="boton secundario"
                            disabled={Boolean(marcando)}
                            onClick={() => void marcar(aviso.id)}
                          >
                            {marcando === aviso.id
                              ? "Guardando…"
                              : "Marcar leído"}
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            <Paginacion
              datos={lista}
              pagina={pagina}
              tamano={20}
              cambiar={setPagina}
            />
          </details>
        )
      )}
    </Panel>
  );
}
