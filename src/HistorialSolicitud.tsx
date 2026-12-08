import type { z } from "zod";
import { cantidad, numeroOrdenes } from "./carga";
import { Panel, fechaHora } from "./componentes";
import type { detalleSolicitudSchema } from "./contratos-admin";

type EventoSolicitud = z.infer<
  typeof detalleSolicitudSchema
>["eventos"][number];

const etiquetasEvento: Record<string, string> = {
  CARGA_ACTUALIZADA: "Corrección de carga",
  DEMORA_ASIGNACION: "Demora de asignación",
  DESVIACION_RUTA: "Desvío de ruta reportado",
};

function CorreccionCarga({
  datos,
}: {
  datos: NonNullable<EventoSolicitud["metadatos"]>;
}) {
  const motivo = datos.motivo?.trim();
  const ordenesAnteriores = datos.cantidad_ordenes_anterior;
  const ordenesNuevas = datos.cantidad_ordenes_nueva;
  return (
    <div className="historial-correccion">
      {ordenesAnteriores !== undefined &&
        ordenesNuevas != null &&
        ordenesAnteriores !== ordenesNuevas && (
          <p>
            {ordenesAnteriores === null
              ? `Órdenes registradas por primera vez: ${numeroOrdenes(ordenesNuevas)}`
              : `Órdenes de ${numeroOrdenes(ordenesAnteriores)} a ${numeroOrdenes(ordenesNuevas)}`}
          </p>
        )}
      {(["tubos", "frascos"] as const).map((tipo) => {
        const anterior = datos[`cantidad_${tipo}_anterior`];
        const nueva = datos[`cantidad_${tipo}_nueva`];
        if (anterior === undefined || nueva === undefined || anterior === nueva)
          return null;
        const etiqueta = tipo === "tubos" ? "Tubos" : "Frascos";
        return (
          <p key={tipo}>
            {anterior === null
              ? `${etiqueta} registrados por primera vez con un conteo de ${cantidad(nueva)}`
              : `${etiqueta} de ${cantidad(anterior)} a ${cantidad(nueva)}`}
          </p>
        );
      })}
      {motivo && (
        <dl className="motivo-historial">
          <dt>Motivo</dt>
          <dd>{motivo}</dd>
        </dl>
      )}
    </div>
  );
}

export function HistorialSolicitud({
  eventos,
  zona,
}: {
  eventos: EventoSolicitud[];
  zona: string;
}) {
  return (
    <Panel titulo="Historial de la solicitud" className="separacion-panel">
      {eventos.length ? (
        <ol className="historial">
          {eventos.map((evento) => (
            <li key={evento.id}>
              <div className="historial-evento">
                <strong>
                  {etiquetasEvento[evento.tipo] ??
                    evento.tipo.replaceAll("_", " ").toLocaleLowerCase("es")}
                </strong>
                {evento.tipo === "CARGA_ACTUALIZADA" && evento.metadatos && (
                  <CorreccionCarga datos={evento.metadatos} />
                )}
              </div>
              <time dateTime={evento.creado_en}>
                {fechaHora(evento.creado_en, zona)}
              </time>
            </li>
          ))}
        </ol>
      ) : (
        <p className="panel-nota">Sin eventos registrados.</p>
      )}
    </Panel>
  );
}
