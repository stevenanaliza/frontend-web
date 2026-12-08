import { sucursalSchema } from "./contratos-admin";
import { TablaRemota, usePaginaRemota } from "./admin-comunes";
import { Etiqueta, Panel } from "./componentes";

export function ListaSucursales({ empresa }: { empresa: string }) {
  const listado = usePaginaRemota(
    `/api/v1/organizaciones/empresas/${encodeURIComponent(empresa)}/sucursales/`,
    sucursalSchema,
    {},
    "sucursales",
  );
  return (
    <Panel
      titulo="Directorio de sucursales"
      extra={
        <button
          className="boton secundario"
          disabled={listado.cargando}
          onClick={listado.recargar}
        >
          Actualizar
        </button>
      }
    >
      <TablaRemota
        consulta={listado}
        tituloVacio="Sin sucursales visibles en esta empresa"
      >
        {(items) => (
          <div
            className="tabla-scroll"
            role="region"
            aria-label="Sucursales"
            tabIndex={0}
          >
            <table>
              <thead>
                <tr>
                  <th>Sucursal</th>
                  <th>Ubicación</th>
                  <th>Contacto</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {items.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <strong>{s.nombre}</strong>
                      {s.codigo && <small>{s.codigo}</small>}
                    </td>
                    <td className="celda-texto">
                      {s.ubicacion.nombre}
                      <small>{s.ubicacion.direccion}</small>
                    </td>
                    <td>
                      {s.telefono ?? "Sin teléfono"}
                      <small>{s.correo ?? "Sin correo"}</small>
                    </td>
                    <td>
                      <Etiqueta tono={s.estado === "ACTIVO" ? "verde" : ""}>
                        {s.estado === "ACTIVO"
                          ? "Activa"
                          : s.estado === "INACTIVO"
                            ? "Inactiva"
                            : s.estado}
                      </Etiqueta>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </TablaRemota>
    </Panel>
  );
}
