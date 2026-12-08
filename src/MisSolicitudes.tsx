import { Link, useSearchParams } from "react-router-dom";
import { PackageSearch } from "lucide-react";
import { Cabecera, TablaRemota, usePaginaRemota } from "./admin-comunes";
import { useAuth } from "./auth";
import { solicitudSchema, estadosSolicitud } from "./contratos-admin";
import { Etiqueta, Panel, fechaHora } from "./componentes";
import { numeroOrdenes } from "./carga";

/** Vista de solicitud: el servidor limita el listado a solicitud.ver_propias. */
export function MisSolicitudes() {
  const { perfil } = useAuth();
  const puedeCrear = perfil?.permisos.includes("solicitud.crear") ?? false;
  const [params, setParams] = useSearchParams();
  const estado = params.get("estado") ?? "";
  const listado = usePaginaRemota("/api/v1/solicitudes/", solicitudSchema, {
    estado,
  });

  function cambiarEstado(valor: string) {
    const siguientes = new URLSearchParams(params);
    if (valor) siguientes.set("estado", valor);
    else siguientes.delete("estado");
    siguientes.delete("pagina");
    setParams(siguientes);
  }

  return (
    <>
      <Cabecera
        titulo="Mis solicitudes"
        texto="Consulta los traslados que has solicitado y crea uno nuevo cuando lo necesites."
        recargar={listado.recargar}
        cargando={listado.cargando}
        accion={
          puedeCrear && (
            <Link className="boton primario" to="/solicitudes/nueva">
              Crear solicitud
            </Link>
          )
        }
      />
      <Panel titulo="Traslados solicitados">
        <label className="campo-form" htmlFor="estado-mis-solicitudes">
          Estado
          <select
            id="estado-mis-solicitudes"
            value={estado}
            onChange={(event) => cambiarEstado(event.target.value)}
          >
            <option value="">Todos los estados</option>
            {Object.entries(estadosSolicitud).map(([codigo, nombre]) => (
              <option key={codigo} value={codigo}>
                {nombre}
              </option>
            ))}
          </select>
        </label>
        <TablaRemota
          consulta={listado}
          tituloVacio="Aún no tienes solicitudes en este estado"
        >
          {(items) => (
            <div
              className="tabla-scroll"
              role="region"
              aria-label="Mis solicitudes"
              tabIndex={0}
            >
              <table>
                <thead>
                  <tr>
                    <th>Solicitud</th>
                    <th>Recorrido</th>
                    <th>Creada</th>
                    <th>Órdenes</th>
                    <th>Estado</th>
                    <th>Detalle</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((solicitud) => (
                    <tr key={solicitud.id}>
                      <td>
                        <strong>{solicitud.numero}</strong>
                        <small>
                          {solicitud.sucursal?.nombre ?? "Sin sucursal"}
                        </small>
                      </td>
                      <td className="celda-texto">
                        {solicitud.origen.nombre}
                        <small>
                          Destino:{" "}
                          {solicitud.destino?.nombre ??
                            solicitud.destino_especial ??
                            "Sin declarar"}
                        </small>
                      </td>
                      <td>
                        {fechaHora(solicitud.creado_en, "America/Tegucigalpa")}
                      </td>
                      <td>{numeroOrdenes(solicitud.cantidad_ordenes)}</td>
                      <td>
                        <Etiqueta
                          tono={solicitud.estado === "DELIVERED" ? "verde" : ""}
                        >
                          {estadosSolicitud[solicitud.estado] ??
                            solicitud.estado}
                        </Etiqueta>
                      </td>
                      <td>
                        <Link
                          className="boton secundario"
                          to={`/solicitudes/${solicitud.id}`}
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
        {puedeCrear &&
          !estado &&
          !listado.cargando &&
          !listado.error &&
          listado.datos?.conteo === 0 && (
            <Link className="boton secundario" to="/solicitudes/nueva">
              <PackageSearch size={17} aria-hidden="true" />
              Crear primera solicitud
            </Link>
          )}
      </Panel>
    </>
  );
}
