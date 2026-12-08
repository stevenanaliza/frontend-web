import { Link } from "react-router-dom";
import { Etiqueta, Panel, numero } from "./componentes";
import { estadosSolicitud, type DatosProximaParada } from "./contratos-admin";

export function ProximaParada({ parada }: { parada: DatosProximaParada }) {
  const ubicacion = parada.ubicacion_nombre ?? parada.destino_especial;
  const distancia = parada.criterio.distancia_metros;
  return (
    <Panel
      titulo="Próxima parada"
      className="separacion-panel"
      extra={
        <Etiqueta tono="azul">
          {parada.tipo === "RECOLECCION" ? "Recolección" : "Entrega"}
        </Etiqueta>
      }
    >
      <div className="panel-interior">
        {ubicacion && <strong>{ubicacion}</strong>}
        <p>{parada.criterio.mensaje}</p>
        {distancia !== null && (
          <p className="ayuda-form">
            {numero(distancia)} m aprox. en línea recta al planificar.
          </p>
        )}
        <div className="acciones">
          <Link to={`/solicitudes/${encodeURIComponent(parada.solicitud_id)}`}>
            {parada.numero_solicitud}
          </Link>
          <Etiqueta>
            {estadosSolicitud[parada.estado_solicitud] ??
              parada.estado_solicitud}
          </Etiqueta>
        </div>
      </div>
    </Panel>
  );
}
