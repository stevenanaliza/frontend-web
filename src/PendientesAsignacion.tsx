import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { Filtros, TablaRemota, usePaginaRemota } from "./admin-comunes";
import { useAuth } from "./auth";
import { AvisosMonitoreo } from "./AvisosMonitoreo";
import { Etiqueta, Panel, fechaHora, numero } from "./componentes";
import {
  estadosSolicitud,
  pendienteAsignacionSchema,
  sucursalSchema,
} from "./contratos-admin";
import { SelectorRemoto } from "./formularios";

export function PendientesAsignacion({ empresa }: { empresa: string }) {
  const { perfil } = useAuth();
  const [params, setParams] = useSearchParams();
  const [sucursalesAbiertas, setSucursalesAbiertas] = useState(false);
  const [actualizacion, setActualizacion] = useState(0);
  const sucursal = params.get("sucursal_id") ?? "";
  const nombreSucursal = params.get("nombre_sucursal");
  const soloConDemora = params.get("solo_con_demora") === "true";
  const puedeElegirSucursal =
    empresa && perfil?.permisos.includes("sucursal.ver");
  const pendientes = usePaginaRemota(
    "/api/v1/solicitudes/pendientes-asignacion/",
    pendienteAsignacionSchema,
    {
      empresa_id: empresa,
      sucursal_id: sucursal,
      solo_con_demora: soloConDemora ? "true" : "",
    },
  );
  function cambiarFiltros(filtros: Record<string, string>) {
    const siguientes = new URLSearchParams(params);
    siguientes.delete("pagina");
    for (const [clave, valor] of Object.entries(filtros)) {
      if (valor) siguientes.set(clave, valor);
      else siguientes.delete(clave);
    }
    setParams(siguientes);
  }

  return (
    <>
      <Filtros
        empresa
        error={pendientes.error}
        conservar={["por", "atencion", "empresa_id"]}
      />
      <Panel
        titulo="Sin asignar"
        extra={
          <button
            type="button"
            className="boton secundario"
            disabled={pendientes.cargando}
            onClick={() => {
              pendientes.recargar();
              setActualizacion((version) => version + 1);
            }}
          >
            <RefreshCw size={16} aria-hidden="true" />
            Actualizar
          </button>
        }
      >
        <div className="panel-interior filtros-pendientes">
          <label className="confirmacion">
            <input
              type="checkbox"
              checked={soloConDemora}
              onChange={(e) =>
                cambiarFiltros({
                  solo_con_demora: e.target.checked ? "true" : "",
                })
              }
            />
            Solo con demora (15 min o más)
          </label>
          {puedeElegirSucursal && (
            <details
              onToggle={(e) => setSucursalesAbiertas(e.currentTarget.open)}
            >
              <summary>
                {nombreSucursal && sucursal
                  ? `Sucursal · ${nombreSucursal}`
                  : "Filtrar por sucursal"}
              </summary>
              {sucursal && (
                <button
                  type="button"
                  className="boton texto"
                  onClick={() =>
                    cambiarFiltros({ sucursal_id: "", nombre_sucursal: "" })
                  }
                >
                  Todas las sucursales
                </button>
              )}
              {sucursalesAbiertas && (
                <SelectorRemoto
                  key={empresa}
                  ruta={`/api/v1/organizaciones/empresas/${encodeURIComponent(empresa)}/sucursales/`}
                  schema={sucursalSchema}
                  etiqueta="Sucursal"
                  nombre="sucursal-pendientes"
                  valor={sucursal}
                  valorNombre={nombreSucursal ?? undefined}
                  cambiar={(id, item) =>
                    cambiarFiltros({
                      sucursal_id: id,
                      nombre_sucursal: item.nombre,
                    })
                  }
                  describir={(item) => item.nombre}
                />
              )}
            </details>
          )}
        </div>
        <TablaRemota
          consulta={pendientes}
          tituloVacio={
            soloConDemora
              ? "Sin solicitudes con demora"
              : "Sin solicitudes pendientes de asignación"
          }
        >
          {(items) => (
            <div
              className="tabla-scroll"
              role="region"
              aria-label="Cola de asignación"
              tabIndex={0}
            >
              <table>
                <thead>
                  <tr>
                    <th scope="col">Solicitud</th>
                    <th scope="col" aria-sort="descending">
                      Espera
                    </th>
                    <th scope="col">Pendiente desde (Honduras)</th>
                    <th scope="col">Estado</th>
                    <th scope="col">Motivo del aviso</th>
                    <th scope="col">Consulta</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <strong>{item.numero}</strong>
                        <small>
                          {item.sucursal?.nombre ?? item.origen_nombre}
                        </small>
                      </td>
                      <td>
                        <Etiqueta tono={item.en_demora ? "ambar" : ""}>
                          {numero(item.minutos_en_espera)} min
                        </Etiqueta>
                        {item.en_demora && <small>Con demora</small>}
                      </td>
                      <td>
                        <time dateTime={item.pendiente_desde}>
                          {fechaHora(
                            item.pendiente_desde,
                            "America/Tegucigalpa",
                          )}
                        </time>
                      </td>
                      <td>
                        {estadosSolicitud[item.estado] ?? item.estado}
                        {item.reasignacion_pendiente && (
                          <small>Reasignación pendiente</small>
                        )}
                        {item.prioridad === "PRIORITY" && (
                          <small>Prioritaria</small>
                        )}
                      </td>
                      <td className="celda-texto">
                        {item.motivo_alerta?.mensaje ??
                          (item.en_demora ? "Motivo aún sin registrar" : "—")}
                      </td>
                      <td>
                        <Link
                          className="boton secundario"
                          to={`/solicitudes/${encodeURIComponent(item.id)}`}
                          state={{ volver: params.toString() }}
                        >
                          Ver detalle
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </TablaRemota>
      </Panel>
      <AvisosMonitoreo actualizado={actualizacion} volver={params.toString()} />
    </>
  );
}
