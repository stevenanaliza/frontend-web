import { cantidad } from "./carga";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Check } from "lucide-react";
import { useAuth } from "./auth";
import { motoristaSchema, type Motorista } from "./contratos-admin";
import { EditarCobertura } from "./CoberturaMotorista";
import { puedeAdministrarCobertura, textoCobertura } from "./cobertura";
import {
  Cabecera,
  Filtros,
  TablaRemota,
  usePaginaRemota,
} from "./admin-comunes";
import { Etiqueta, Panel, estados, numero } from "./componentes";
import {
  puedeVerReportes,
  empresaDeConsulta,
  puedeElegirEmpresa,
} from "./permisos";
import { NuevoMotorista } from "./Altas";
import { EstadoAlmuerzo } from "./EstadoAlmuerzo";

export function Motoristas() {
  const { perfil } = useAuth();
  const [params] = useSearchParams();
  const empresa = empresaDeConsulta(perfil, params.get("empresa_id"));
  const [nuevo, setNuevo] = useState(params.get("crear") === "1");
  const [mensaje, setMensaje] = useState("");
  const [cobertura, setCobertura] = useState<Motorista | null>(null);
  const listado = usePaginaRemota("/api/v1/repartidores/", motoristaSchema, {
    empresa_id: puedeElegirEmpresa(perfil) ? "" : empresa,
    activo: params.get("activo") ?? "",
    estado_operativo: params.get("estado_operativo") ?? "",
    capacidad: params.get("capacidad") ?? "",
    en_almuerzo: params.get("en_almuerzo") ?? "",
    pais_operacion_id: params.get("pais_operacion_id") ?? "",
    departamento_operacion: params.get("departamento_operacion") ?? "",
    cobertura_configurada: params.get("cobertura_configurada") ?? "",
  });
  return (
    <>
      <Cabecera
        titulo="Motoristas"
        texto="Estado operativo, capacidad y límites calculados por el servidor."
        recargar={listado.recargar}
        cargando={listado.cargando}
        accion={
          <>
            {perfil?.permisos.includes("empresa.ver") && (
              <Link
                className="boton secundario"
                to={`/limites-motoristas${puedeElegirEmpresa(perfil) && empresa ? `?empresa_id=${encodeURIComponent(empresa)}` : ""}`}
              >
                Límites compartidos
              </Link>
            )}
            {perfil?.permisos.includes("repartidor.administrar") ? (
              <button
                className="boton primario"
                onClick={() => {
                  setCobertura(null);
                  setNuevo(!nuevo);
                }}
              >
                Crear motorista
              </button>
            ) : undefined}
          </>
        }
      />
      {nuevo && perfil?.permisos.includes("repartidor.administrar") && (
        <NuevoMotorista
          cerrar={() => setNuevo(false)}
          creado={() => {
            setNuevo(false);
            setMensaje("Perfil de motorista creado.");
            listado.recargar();
          }}
        />
      )}
      {cobertura && (
        <EditarCobertura
          key={cobertura.id}
          motorista={cobertura}
          cerrar={() => setCobertura(null)}
          guardada={() => {
            setCobertura(null);
            setMensaje("Cobertura de operación actualizada.");
            listado.recargar();
          }}
        />
      )}
      <Filtros empresa={!puedeElegirEmpresa(perfil)} error={listado.error}>
        <label htmlFor="cobertura_configurada">
          Cobertura
          <select
            id="cobertura_configurada"
            name="cobertura_configurada"
            defaultValue={params.get("cobertura_configurada") ?? ""}
          >
            <option value="">Todos</option>
            <option value="true">Configurada</option>
            <option value="false">Departamento pendiente</option>
          </select>
        </label>
        <label htmlFor="departamento_operacion">
          Departamento
          <input
            id="departamento_operacion"
            name="departamento_operacion"
            maxLength={150}
            defaultValue={params.get("departamento_operacion") ?? ""}
          />
        </label>
        <label htmlFor="pais_operacion_id">
          País de operación (ID)
          <input
            id="pais_operacion_id"
            name="pais_operacion_id"
            pattern="[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"
            defaultValue={params.get("pais_operacion_id") ?? ""}
          />
        </label>
        <label htmlFor="en_almuerzo">
          Almuerzo
          <select
            id="en_almuerzo"
            name="en_almuerzo"
            defaultValue={params.get("en_almuerzo") ?? ""}
          >
            <option value="">Todos</option>
            <option value="true">En almuerzo</option>
            <option value="false">Fuera de almuerzo</option>
          </select>
        </label>
        <label htmlFor="activo">
          Perfil
          <select
            id="activo"
            name="activo"
            defaultValue={params.get("activo") ?? ""}
          >
            <option value="">Todos</option>
            <option value="true">Activos</option>
            <option value="false">Inactivos</option>
          </select>
        </label>
        <label htmlFor="estado_operativo">
          Estado operativo
          <select
            id="estado_operativo"
            name="estado_operativo"
            defaultValue={params.get("estado_operativo") ?? ""}
          >
            <option value="">Todos</option>
            {[
              "OFFLINE",
              "AVAILABLE",
              "ON_ROUTE",
              "PAUSED",
              "OUT_OF_SERVICE",
            ].map((e) => (
              <option value={e} key={e}>
                {estados[e]}
              </option>
            ))}
          </select>
        </label>
      </Filtros>
      {mensaje && (
        <div className="exito" role="status">
          <Check size={18} aria-hidden="true" />
          {mensaje}
        </div>
      )}
      <Panel titulo="Directorio de motoristas">
        <p className="panel-nota">
          Cada motorista tiene su propio cupo, calculado con los límites
          compartidos vigentes de su empresa o red.
        </p>
        <TablaRemota
          consulta={listado}
          tituloVacio="No hay motoristas para estos filtros"
        >
          {(items) => (
            <>
              {params.get("en_almuerzo") &&
                items.some((m) => m.en_almuerzo === undefined) && (
                  <p className="aviso" role="status">
                    El servidor todavía no informa el estado de almuerzo. No se
                    puede confirmar que haya aplicado este filtro.
                  </p>
                )}
              <div
                className="tabla-scroll"
                role="region"
                aria-label="Directorio de motoristas"
                tabIndex={0}
              >
                <table>
                  <thead>
                    <tr>
                      <th>Motorista</th>
                      <th>Vehículo</th>
                      <th>Estado</th>
                      <th>Almuerzo</th>
                      <th>Departamento de operación</th>
                      <th>Carga actual</th>
                      <th>Cupo disponible</th>
                      <th>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((m) => (
                      <tr key={m.id}>
                        <td>
                          <strong>
                            {m.usuario.nombres} {m.usuario.apellidos}
                          </strong>
                          <small>{m.usuario.correo}</small>
                          <small>
                            {m.activo ? "Perfil activo" : "Perfil inactivo"}
                          </small>
                        </td>
                        <td>{m.vehiculo?.placa ?? "Sin vehículo"}</td>
                        <td>
                          <Etiqueta>
                            {estados[m.estado_operativo] ?? m.estado_operativo}
                          </Etiqueta>
                          <small>{estados[m.capacidad] ?? m.capacidad}</small>
                        </td>
                        <td>
                          <EstadoAlmuerzo motorista={m} />
                        </td>
                        <td>
                          <Etiqueta
                            tono={
                              m.cobertura_configurada === false ? "ambar" : ""
                            }
                          >
                            {textoCobertura(m)}
                          </Etiqueta>
                          {m.cobertura_configurada === false && (
                            <small>
                              No recibirá solicitudes nuevas hasta configurar la
                              cobertura.
                            </small>
                          )}
                          {puedeElegirEmpresa(perfil) &&
                            m.pais_operacion_id && (
                              <small>País (ID): {m.pais_operacion_id}</small>
                            )}
                        </td>
                        <td>
                          <strong>
                            {numero(m.tubos_comprometidos)} /{" "}
                            {numero(m.limite_tubos)} tubos
                          </strong>
                          <small>
                            {cantidad(m.frascos_comprometidos)} /{" "}
                            {cantidad(m.limite_frascos)} frascos
                          </small>
                          <small>
                            {m.solicitudes_activas} / {m.limite_solicitudes}{" "}
                            solicitudes activas
                          </small>
                          {(m.solicitudes_sin_cantidad_frascos === undefined ||
                            m.solicitudes_sin_cantidad_frascos > 0) && (
                            <small className="advertencia-texto">
                              Frascos sin registrar:{" "}
                              {cantidad(m.solicitudes_sin_cantidad_frascos)}
                            </small>
                          )}
                          {m.solicitudes_sin_cantidad_tubos > 0 && (
                            <small className="advertencia-texto">
                              Carga parcial: {m.solicitudes_sin_cantidad_tubos}{" "}
                              sin cantidad
                            </small>
                          )}
                        </td>
                        <td>
                          {numero(m.tubos_disponibles)} tubos
                          <small>
                            {cantidad(m.frascos_disponibles)} frascos
                          </small>
                          <small>
                            {m.puede_recibir_solicitudes
                              ? "Puede recibir solicitudes"
                              : "No puede recibir solicitudes"}
                          </small>
                        </td>
                        <td>
                          <div className="acciones-celda">
                            {puedeAdministrarCobertura(
                              perfil,
                              m.empresa_id,
                            ) && (
                              <button
                                className="boton texto"
                                onClick={() => {
                                  setNuevo(false);
                                  setCobertura(m);
                                }}
                                aria-label={`Configurar departamento de ${m.usuario.nombres} ${m.usuario.apellidos}`}
                              >
                                Configurar departamento
                              </button>
                            )}
                            {perfil && puedeVerReportes(perfil) && (
                              <Link
                                className="boton texto"
                                to={`/motoristas/${m.id}`}
                              >
                                Ver resumen
                              </Link>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </TablaRemota>
      </Panel>
    </>
  );
}
