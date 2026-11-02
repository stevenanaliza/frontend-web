import { useEffect, useRef, useState, type FormEvent } from "react";
import { Image, X } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { api, ApiError } from "./api";
import { evidenciaSchema, type Evidencia } from "./contratos-admin";
import { horaInicioAlmuerzo as fechaHoraServidor } from "./almuerzos";
import {
  Cabecera,
  Campo,
  TablaRemota,
  uuidPattern,
  usePaginaRemota,
} from "./admin-comunes";
import {
  Cargando,
  ErrorVista,
  Panel,
  fechaHora,
  numero,
  temperatura,
} from "./componentes";

const tipos: Record<string, string> = {
  FOTO_RECOLECCION: "Foto de recolección",
  FOTO_ENTREGA: "Foto de entrega",
  FOTO_INCIDENCIA: "Foto de incidencia",
};
export function estadoImagen(
  evidencia: Pick<
    Evidencia,
    "archivo_disponible" | "imagen_expira_en" | "imagen_eliminada_en"
  >,
) {
  if (evidencia.archivo_disponible) return "Imagen disponible";
  return evidencia.imagen_eliminada_en
    ? "Imagen eliminada por retención"
    : "Imagen no disponible";
}
function ImagenEvidencia({
  solicitudId,
  evidencia,
  cerrar,
  noDisponible,
}: {
  solicitudId: string;
  evidencia: Evidencia;
  cerrar: () => void;
  noDisponible: (status: 404 | 410) => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [version, setVersion] = useState(0);
  const confirmarEstado = useRef(noDisponible);
  confirmarEstado.current = noDisponible;
  useEffect(() => {
    let activa = true;
    let objectUrl: string | undefined;
    const abort = new AbortController();
    setUrl(null);
    setError(null);
    api
      .archivo(
        `/api/v1/solicitudes/${encodeURIComponent(solicitudId)}/evidencias/${encodeURIComponent(evidencia.id)}/archivo/`,
        abort.signal,
      )
      .then((blob) => {
        if (!activa) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch((e) => {
        if (activa) {
          setError(e);
          if (e instanceof ApiError && (e.status === 404 || e.status === 410))
            confirmarEstado.current(e.status);
        }
      });
    return () => {
      activa = false;
      abort.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [solicitudId, evidencia.id, version]);
  return (
    <section className="visor-evidencia" aria-label="Imagen de evidencia">
      <div className="visor-titulo">
        <h3>{tipos[evidencia.tipo] ?? evidencia.tipo}</h3>
        <button type="button" className="boton secundario" onClick={cerrar}>
          <X size={17} aria-hidden="true" />
          Cerrar imagen
        </button>
      </div>
      {error instanceof ApiError && [404, 410].includes(error.status) ? (
        <div className="estado" role="status">
          <Image size={26} aria-hidden="true" />
          <p>
            {error.status === 410
              ? "Imagen eliminada por retención"
              : "Imagen no disponible"}
          </p>
          <p>El registro de evidencia y sus datos se conservan.</p>
        </div>
      ) : error ? (
        <ErrorVista error={error} reintentar={() => setVersion((v) => v + 1)} />
      ) : url ? (
        <img
          src={url}
          alt={`${tipos[evidencia.tipo] ?? evidencia.tipo} de la solicitud consultada`}
        />
      ) : (
        <Cargando texto="Cargando archivo protegido…" />
      )}
    </section>
  );
}
export function EvidenciasSolicitud({ solicitudId }: { solicitudId: string }) {
  const evidencias = usePaginaRemota(
    `/api/v1/solicitudes/${encodeURIComponent(solicitudId)}/evidencias/`,
    evidenciaSchema,
    {},
    "evidencias",
  );
  const [seleccion, setSeleccion] = useState<Evidencia | null>(null);
  const [estadosConfirmados, setEstadosConfirmados] = useState<
    Record<string, 404 | 410>
  >({});
  useEffect(
    () => setSeleccion(null),
    [solicitudId, evidencias.pagina, evidencias.tamano],
  );
  const seleccionActual =
    evidencias.cargando || evidencias.error
      ? undefined
      : evidencias.datos?.resultados.find(
          (e) => e.id === seleccion?.id && e.archivo_disponible,
        );
  return (
    <Panel titulo="Evidencias de la solicitud" className="separacion-panel">
      <TablaRemota
        consulta={evidencias}
        tituloVacio="Sin evidencias registradas"
      >
        {(items) => (
          <div
            className="tabla-scroll"
            role="region"
            aria-label="Evidencias registradas"
            tabIndex={0}
          >
            <table>
              <thead>
                <tr>
                  <th>Evidencia</th>
                  <th>Hora oficial (UTC)</th>
                  <th>Temperatura</th>
                  <th>Archivo</th>
                </tr>
              </thead>
              <tbody>
                {items.map((e) => (
                  <tr key={e.id}>
                    <td>
                      <strong>{tipos[e.tipo] ?? e.tipo}</strong>
                      <small className="celda-texto">
                        {e.notas ?? "Sin notas"}
                      </small>
                    </td>
                    <td>{fechaHora(e.capturada_en, "UTC")}</td>
                    <td>
                      {temperatura(e.temperatura_contenedor_c)}
                      <small>
                        {e.fuente_temperatura === "MANUAL"
                          ? "Manual"
                          : e.fuente_temperatura === "AUTOMATICA"
                            ? "Automática"
                            : (e.fuente_temperatura ?? "Sin fuente registrada")}
                      </small>
                    </td>
                    <td>
                      {e.archivo_disponible && !estadosConfirmados[e.id] ? (
                        <button
                          className="boton secundario"
                          onClick={() => setSeleccion(e)}
                        >
                          <Image size={17} aria-hidden="true" />
                          Ver imagen
                        </button>
                      ) : (
                        <span>
                          {estadosConfirmados[e.id] === 410
                            ? "Imagen eliminada por retención"
                            : estadosConfirmados[e.id] === 404
                              ? "Imagen no disponible"
                              : estadoImagen(e)}
                        </span>
                      )}
                      {e.imagen_expira_en && (
                        <small>
                          {e.archivo_disponible && !estadosConfirmados[e.id]
                            ? "Disponible hasta"
                            : "Fecha de vencimiento:"}{" "}
                          {fechaHoraServidor(e.imagen_expira_en)}
                        </small>
                      )}
                      {e.imagen_eliminada_en && (
                        <small>
                          Eliminada el{" "}
                          {fechaHoraServidor(e.imagen_eliminada_en)}
                        </small>
                      )}
                      <small>{numero(e.tamano_bytes / 1024, 1)} KB</small>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </TablaRemota>
      {seleccionActual && (
        <ImagenEvidencia
          key={seleccionActual.id}
          solicitudId={solicitudId}
          evidencia={seleccionActual}
          cerrar={() => setSeleccion(null)}
          noDisponible={(status) =>
            setEstadosConfirmados((estados) => ({
              ...estados,
              [seleccionActual.id]: status,
            }))
          }
        />
      )}
    </Panel>
  );
}
export function Evidencias() {
  const [params, setParams] = useSearchParams();
  const id = params.get("solicitud_id") ?? "";
  function consultar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setParams({
      solicitud_id: String(
        new FormData(event.currentTarget).get("solicitud_id"),
      ).trim(),
    });
  }
  return (
    <>
      <Cabecera
        titulo="Evidencias"
        texto="Consulta las fotografías y temperaturas registradas en una solicitud."
      />
      <section className="panel filtros">
        <form key={id} className="consulta-evidencia" onSubmit={consultar}>
          <Campo
            nombre="solicitud_id"
            etiqueta="Identificador de la solicitud"
            pattern={uuidPattern}
            defaultValue={id}
            required
          />
          <button className="boton primario">Consultar evidencias</button>
        </form>
        <p className="ayuda-form">
          También puedes abrir las evidencias desde el detalle de una solicitud.
        </p>
      </section>
      {id && <EvidenciasSolicitud key={id} solicitudId={id} />}
    </>
  );
}
