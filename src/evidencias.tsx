import { useEffect, useRef, useState, type FormEvent } from "react";
import { Image, X } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { api, ApiError, parsear } from "./api";
import { useAuth } from "./auth";
import {
  evidenciaSchema,
  motoristaSchema,
  type Evidencia,
} from "./contratos-admin";
import { paginaSchema } from "./contratos";
import { horaInicioAlmuerzo as fechaHoraServidor } from "./almuerzos";
import { Cabecera, Campo, TablaRemota, usePaginaRemota } from "./admin-comunes";
import {
  Cargando,
  ErrorVista,
  Paginacion,
  Panel,
  Vacio,
  fechaHora,
  numero,
  temperatura,
  useConsulta,
} from "./componentes";
import { SelectorRemoto } from "./formularios";
import {
  fechaHonduras,
  ordenesDelDia,
  zonaHonduras,
} from "./ordenes-evidencias";
import { empresaDeConsulta } from "./permisos";

const tamanoPagina = 10;
const paginaEvidencias = paginaSchema(evidenciaSchema);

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
    tamanoPagina,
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
            <table className="tabla-tarjetas" role="table">
              <thead role="rowgroup">
                <tr role="row">
                  <th role="columnheader">Evidencia</th>
                  <th role="columnheader">Hora oficial (UTC)</th>
                  <th role="columnheader">Temperatura</th>
                  <th role="columnheader">Archivo</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {items.map((e) => (
                  <tr key={e.id} role="row">
                    <td role="cell" className="tarjeta-ancho">
                      <strong>{tipos[e.tipo] ?? e.tipo}</strong>
                      <small className="celda-texto">
                        {e.notas ?? "Sin notas"}
                      </small>
                    </td>
                    <td role="cell">
                      <span className="tarjeta-etiqueta" aria-hidden="true">
                        Hora oficial (UTC)
                      </span>
                      <time dateTime={e.capturada_en}>
                        {fechaHora(e.capturada_en, "UTC")}
                      </time>
                    </td>
                    <td role="cell">
                      <span className="tarjeta-etiqueta" aria-hidden="true">
                        Temperatura
                      </span>
                      {temperatura(e.temperatura_contenedor_c)}
                      <small>
                        {e.fuente_temperatura === "MANUAL"
                          ? "Manual"
                          : e.fuente_temperatura === "AUTOMATICA"
                            ? "Automática"
                            : (e.fuente_temperatura ?? "Sin fuente registrada")}
                      </small>
                    </td>
                    <td role="cell" className="tarjeta-ancho tarjeta-accion">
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
  if (!id) return <EvidenciasDiarias />;
  return (
    <>
      <Cabecera
        titulo="Evidencias"
        texto="Consulta las fotografías y temperaturas registradas en esta solicitud."
        accion={
          <button
            type="button"
            className="boton secundario"
            onClick={() => {
              const siguiente = new URLSearchParams(params);
              siguiente.delete("solicitud_id");
              siguiente.delete("pagina_evidencias");
              setParams(siguiente);
            }}
          >
            Volver a las órdenes del día
          </button>
        }
      />
      <EvidenciasSolicitud key={id} solicitudId={id} />
    </>
  );
}

function EvidenciasDiarias() {
  const { perfil } = useAuth();
  const [params, setParams] = useSearchParams();
  const [ordenAbierta, setOrdenAbierta] = useState("");
  const [mostrarMotoristas, setMostrarMotoristas] = useState(false);
  const botonMotoristas = useRef<HTMLButtonElement>(null);
  const [motoristaElegido, setMotoristaElegido] = useState({
    id: "",
    nombre: "",
  });
  const fecha = params.get("fecha") || fechaHonduras(new Date());
  const empresa = empresaDeConsulta(perfil, params.get("empresa_id"));
  const numeroOrden = params.get("numero") ?? "";
  const permiteElegirMotorista =
    perfil?.permisos.includes("repartidor.ver") === true;
  const motoristaId = permiteElegirMotorista
    ? (params.get("motorista_id") ?? "")
    : "";
  const claveDia = `${empresa}:${fecha}`;
  const listado = useConsulta(
    (signal) => ordenesDelDia(empresa, fecha, signal),
    claveDia,
  );
  const ordenes =
    listado.datos?.filter(
      (orden) =>
        (!motoristaId || orden.repartidor_asignado_id === motoristaId) &&
        orden.numero.toUpperCase().includes(numeroOrden.toUpperCase()),
    ) ?? [];
  const paginas = Math.max(1, Math.ceil(ordenes.length / tamanoPagina));
  const pagina = Math.min(
    paginas,
    Math.max(1, Math.trunc(Number(params.get("pagina")) || 1)),
  );
  const ordenesVisibles = ordenes.slice(
    (pagina - 1) * tamanoPagina,
    pagina * tamanoPagina,
  );

  function aplicarFiltros(campos: Record<string, string>) {
    const siguiente = new URLSearchParams(params);
    for (const [nombre, valor] of Object.entries(campos)) {
      if (valor) siguiente.set(nombre, valor);
      else siguiente.delete(nombre);
    }
    siguiente.delete("pagina");
    siguiente.delete("pagina_evidencias");
    setOrdenAbierta("");
    setParams(siguiente);
  }
  function buscar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const datos = new FormData(event.currentTarget);
    aplicarFiltros({
      fecha: String(datos.get("fecha") ?? ""),
      numero: String(datos.get("numero") ?? "").trim(),
    });
  }
  function cambiarPagina(nueva: number) {
    const siguiente = new URLSearchParams(params);
    siguiente.set("pagina", String(nueva));
    siguiente.delete("pagina_evidencias");
    setOrdenAbierta("");
    setParams(siguiente);
  }
  function alternarOrden(id: string) {
    setOrdenAbierta(ordenAbierta === id ? "" : id);
    if (params.has("pagina_evidencias")) {
      const siguiente = new URLSearchParams(params);
      siguiente.delete("pagina_evidencias");
      setParams(siguiente, { replace: true });
    }
  }
  return (
    <>
      <Cabecera
        titulo="Evidencias"
        texto="Consulta evidencias por fecha de creación de la orden, número o motorista asignado."
        recargar={listado.recargar}
        cargando={listado.cargando}
      />
      <section className="panel filtros" aria-label="Filtros de evidencias">
        <form
          key={`${fecha}:${numeroOrden}`}
          className="consulta-evidencia"
          onSubmit={buscar}
        >
          <Campo
            nombre="fecha"
            etiqueta="Fecha de la orden"
            type="date"
            defaultValue={fecha}
            required
          />
          <Campo
            nombre="numero"
            etiqueta="Número de orden"
            type="search"
            defaultValue={numeroOrden}
            placeholder="Escribe el número o una parte"
          />
          <button className="boton primario">Buscar</button>
        </form>
        {permiteElegirMotorista && (
          <div className="filtro-motorista-evidencias">
            <button
              ref={botonMotoristas}
              type="button"
              className="boton secundario"
              aria-expanded={mostrarMotoristas}
              onClick={() => setMostrarMotoristas((visible) => !visible)}
            >
              {motoristaId && motoristaElegido.id === motoristaId
                ? motoristaElegido.nombre
                : "Filtrar por motorista"}
            </button>
            {motoristaId && (
              <button
                type="button"
                className="boton texto"
                onClick={() => {
                  botonMotoristas.current?.focus();
                  setMostrarMotoristas(false);
                  aplicarFiltros({ motorista_id: "" });
                }}
              >
                Quitar filtro de motorista
              </button>
            )}
            {mostrarMotoristas && (
              <SelectorRemoto
                ruta="/api/v1/repartidores/"
                schema={motoristaSchema}
                filtros={{ empresa_id: empresa }}
                nombre="motorista_evidencias"
                etiqueta="Motorista asignado"
                valor={motoristaId}
                describir={(motorista) =>
                  `${motorista.usuario.nombres} ${motorista.usuario.apellidos}`
                }
                valorNombre={
                  motoristaElegido.id === motoristaId
                    ? motoristaElegido.nombre
                    : undefined
                }
                cambiar={(id, motorista) => {
                  botonMotoristas.current?.focus();
                  setMotoristaElegido({
                    id,
                    nombre: `${motorista.usuario.nombres} ${motorista.usuario.apellidos}`,
                  });
                  setMostrarMotoristas(false);
                  aplicarFiltros({ motorista_id: id });
                }}
              />
            )}
          </div>
        )}
      </section>
      <Panel titulo="Órdenes del día">
        {listado.cargando ? (
          <Cargando texto="Consultando órdenes del día…" />
        ) : listado.error ? (
          <ErrorVista error={listado.error} reintentar={listado.recargar} />
        ) : ordenesVisibles.length ? (
          <>
            <div
              className="tabla-scroll"
              role="region"
              aria-label="Tabla de órdenes del día"
              tabIndex={0}
            >
              <table className="tabla-tarjetas" role="table">
                <thead role="rowgroup">
                  <tr role="row">
                    <th role="columnheader" scope="col">
                      Número de orden
                    </th>
                    <th role="columnheader" scope="col" aria-sort="descending">
                      Creada (Honduras)
                    </th>
                    <th role="columnheader" scope="col">
                      Evidencias
                    </th>
                  </tr>
                </thead>
                <tbody role="rowgroup">
                  {ordenesVisibles.map((orden) => (
                    <OrdenEvidencias
                      key={`${claveDia}:${orden.id}`}
                      orden={orden}
                      abierta={ordenAbierta === orden.id}
                      alternar={() => alternarOrden(orden.id)}
                    />
                  ))}
                </tbody>
              </table>
            </div>
            <Paginacion
              datos={{
                conteo: ordenes.length,
                pagina_anterior: pagina > 1 ? String(pagina - 1) : null,
                pagina_siguiente: pagina < paginas ? String(pagina + 1) : null,
              }}
              pagina={pagina}
              tamano={tamanoPagina}
              cambiar={cambiarPagina}
            />
          </>
        ) : (
          <Vacio
            titulo="Sin órdenes para estos filtros"
            texto="Prueba con otra fecha o con una parte del número de orden."
          />
        )}
      </Panel>
    </>
  );
}

function OrdenEvidencias({
  orden,
  abierta,
  alternar,
}: {
  orden: { id: string; numero: string; creado_en: string };
  abierta: boolean;
  alternar: () => void;
}) {
  const ruta = `/api/v1/solicitudes/${encodeURIComponent(orden.id)}/evidencias/?pagina=1&tamano_pagina=1`;
  const resumen = useConsulta(
    async (signal) =>
      parsear(paginaEvidencias, await api.solicitar(ruta, { signal })),
    ruta,
  );
  const total = resumen.datos?.conteo;
  const primera = resumen.datos?.resultados[0];
  return (
    <>
      <tr role="row">
        <td role="cell" className="tarjeta-ancho">
          <strong>{orden.numero}</strong>
        </td>
        <td role="cell" className="tarjeta-ancho">
          <span className="tarjeta-etiqueta" aria-hidden="true">
            Creada (Honduras)
          </span>
          <time dateTime={orden.creado_en}>
            {fechaHora(orden.creado_en, zonaHonduras)}
          </time>
        </td>
        <td role="cell" className="tarjeta-ancho tarjeta-accion">
          <small>
            {resumen.cargando
              ? "Consultando…"
              : total === 0
                ? "Sin evidencias"
                : total !== undefined
                  ? `${numero(total)} ${total === 1 ? "evidencia" : "evidencias"}`
                  : "Consulta el detalle"}
          </small>
          {primera && <small>{tipos[primera.tipo] ?? primera.tipo}</small>}
          {primera && <small>{estadoImagen(primera)}</small>}
          {total !== 0 && (
            <button
              type="button"
              className="boton secundario"
              aria-expanded={abierta}
              aria-label={`${abierta ? "Cerrar" : "Ver"} evidencias de ${orden.numero}`}
              onClick={alternar}
            >
              {abierta ? "Cerrar evidencias" : "Ver evidencias"}
            </button>
          )}
        </td>
      </tr>
      {abierta && (
        <tr role="row" className="fila-gestion-ubicacion">
          <td role="cell" colSpan={3} className="tarjeta-ancho">
            <EvidenciasSolicitud solicitudId={orden.id} />
          </td>
        </tr>
      )}
    </>
  );
}
