import {
  ArrowLeft,
  Bike,
  Building2,
  CheckCircle,
  Clock,
  MapPin,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api, consulta, ContratoError, parsear } from "./api";
import { useAuth } from "./auth";
import {
  Cargando,
  ErrorVista,
  Etiqueta,
  Panel,
  Vacio,
  fecha,
  fechaHora,
  numero,
  useConsulta,
} from "./componentes";
import { estadosSolicitud } from "./contratos-admin";
import {
  empresaDetalleSchema,
  resumenOperativoEmpresaSchema,
  type ResumenOperativoEmpresa,
} from "./contratos-gestion";
import { puedeElegirEmpresa } from "./permisos";
import "./empresa.css";

export function EmpresaDetalle({
  id,
  volver,
}: {
  id: string;
  volver?: string;
}) {
  const { perfil } = useAuth();
  const ruta = `/api/v1/organizaciones/empresas/${encodeURIComponent(id)}/`;
  const detalle = useConsulta(
    async (signal) =>
      parsear(empresaDetalleSchema, await api.solicitar(ruta, { signal })),
    ruta,
  );
  const empresa = detalle.datos;
  const red = puedeElegirEmpresa(perfil);
  const puedeOperacion = perfil?.permisos.includes("solicitud.ver") === true;

  return (
    <div className="empresa-detalle">
      {volver && (
        <Link to={volver} className="enlace-volver">
          <ArrowLeft size={17} aria-hidden="true" /> Volver a Empresas
        </Link>
      )}
      <h1>{red ? "Detalle de empresa" : "Mi empresa"}</h1>
      {detalle.cargando ? (
        <Cargando texto="Consultando empresa…" />
      ) : detalle.error ? (
        <ErrorVista error={detalle.error} reintentar={detalle.recargar} />
      ) : (
        empresa && (
          <>
            <section
              className="empresa-identidad"
              aria-labelledby="empresa-identidad-titulo"
            >
              <div className="empresa-identidad-datos">
                <span className="empresa-insignia">
                  <Building2 size={26} aria-hidden="true" />
                </span>
                <div>
                  <h2 id="empresa-identidad-titulo">{empresa.nombre}</h2>
                  {empresa.razon_social &&
                    empresa.razon_social !== empresa.nombre && (
                      <p>{empresa.razon_social}</p>
                    )}
                  <div className="empresa-ubicacion">
                    <span>
                      <MapPin size={15} aria-hidden="true" />{" "}
                      {empresa.pais.nombre}
                    </span>
                    <Etiqueta tono={empresa.estado === "ACTIVO" ? "verde" : ""}>
                      {empresa.estado === "ACTIVO" ? "Activa" : empresa.estado}
                    </Etiqueta>
                  </div>
                </div>
              </div>
              <div className="empresa-contacto">
                {empresa.correo && (
                  <a href={`mailto:${empresa.correo}`}>{empresa.correo}</a>
                )}
                {empresa.telefono && (
                  <a href={`tel:${empresa.telefono}`}>{empresa.telefono}</a>
                )}
                {empresa.identificacion_fiscal && (
                  <small>ID fiscal {empresa.identificacion_fiscal}</small>
                )}
              </div>
            </section>

            {puedeOperacion && <OperacionEmpresa id={id} />}
          </>
        )
      )}
    </div>
  );
}

function OperacionEmpresa({ id }: { id: string }) {
  const [diaElegido, setDiaElegido] = useState("");
  const [hoy, setHoy] = useState("");
  const [fechaBorrador, setFechaBorrador] = useState<string | null>(null);
  const rutaResumen = `/api/v1/organizaciones/empresas/${encodeURIComponent(id)}/resumen-operativo/${consulta({ fecha_operativa: diaElegido })}`;
  const consultaDia = useConsulta(async (signal) => {
    const resultado = parsear(
      resumenOperativoEmpresaSchema,
      await api.solicitar(rutaResumen, { signal }),
    );
    if (resultado.empresa_id !== id) throw new ContratoError(["empresa_id"]);
    if (diaElegido && resultado.fecha_operativa !== diaElegido)
      throw new ContratoError(["fecha_operativa"]);
    if (!diaElegido && !signal.aborted) setHoy(resultado.fecha_operativa);
    return resultado;
  }, rutaResumen);
  const resumen = consultaDia.datos;
  const dia = diaElegido || hoy;

  function consultar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hoy) return;
    const seleccion = String(
      new FormData(event.currentTarget).get("fecha") ?? "",
    );
    const historialSolicitado = seleccion === hoy ? "" : seleccion;
    setFechaBorrador(null);
    if (historialSolicitado === diaElegido) consultaDia.recargar();
    else setDiaElegido(historialSolicitado);
  }

  return (
    <section
      aria-labelledby="empresa-operacion-titulo"
      className="empresa-operacion"
    >
      <div className="empresa-operacion-cabecera">
        <div>
          <h2 id="empresa-operacion-titulo">Operación del día</h2>
          {dia && (
            <p>
              <time dateTime={dia}>{fecha(dia)}</time>
            </p>
          )}
        </div>
        <form onSubmit={consultar} className="empresa-fecha">
          <label htmlFor="empresa-fecha">
            Fecha operativa
            <input
              id="empresa-fecha"
              name="fecha"
              type="date"
              value={fechaBorrador ?? dia}
              onChange={(event) => setFechaBorrador(event.target.value)}
              max={hoy || "9999-12-30"}
              required
            />
          </label>
          <button
            type="submit"
            className="boton primario"
            disabled={!hoy || consultaDia.cargando}
          >
            Consultar
          </button>
          <button
            type="button"
            className="boton secundario"
            disabled={!diaElegido && (!fechaBorrador || fechaBorrador === hoy)}
            onClick={() => {
              setFechaBorrador(null);
              setDiaElegido("");
            }}
          >
            Hoy
          </button>
        </form>
      </div>
      {consultaDia.cargando ? (
        <Cargando texto="Consultando operación del día…" />
      ) : consultaDia.error ? (
        <ErrorVista
          error={consultaDia.error}
          reintentar={consultaDia.recargar}
        />
      ) : (
        resumen && (
          <>
            <dl className="empresa-indicadores">
              <Indicador
                icono={CheckCircle}
                titulo="Entregas completadas"
                valor={resumen.entregadas_hoy}
                acento
              />
              <Indicador
                icono={Bike}
                titulo="Servicios en curso"
                valor={resumen.servicios_en_curso}
              />
              <Indicador
                icono={Clock}
                titulo="Pendientes de asignación"
                valor={resumen.pendientes_asignacion}
              />
            </dl>
            <div className="empresa-operacion-paneles">
              <Panel titulo="Entregas por motorista">
                <EntregasEmpresa resumen={resumen} />
              </Panel>
              <Panel titulo="Destinos">
                {resumen.servicios_activos.length ||
                resumen.destinos_completados.length ? (
                  <>
                    {resumen.servicios_activos.length > 0 && (
                      <ServiciosEmpresa servicios={resumen.servicios_activos} />
                    )}
                    {resumen.destinos_completados.length > 0 && (
                      <DestinosEntregados resumen={resumen} />
                    )}
                  </>
                ) : (
                  <Vacio
                    titulo="Sin destinos para esta fecha"
                    texto="Aquí aparecen las paradas en curso y las entregas completadas."
                  />
                )}
              </Panel>
            </div>
          </>
        )
      )}
    </section>
  );
}

function Indicador({
  icono: Icono,
  titulo,
  valor,
  acento = false,
}: {
  icono: typeof CheckCircle;
  titulo: string;
  valor: number | null;
  acento?: boolean;
}) {
  return (
    <div className={acento ? "empresa-indicador-principal" : undefined}>
      <dt>
        <Icono size={18} aria-hidden="true" /> {titulo}
      </dt>
      <dd>{valor === null ? <small>Solo hoy</small> : numero(valor)}</dd>
    </div>
  );
}

function EntregasEmpresa({ resumen }: { resumen: ResumenOperativoEmpresa }) {
  const motoristas = [...resumen.entregas_por_motorista].sort(
    (a, b) => b.entregadas_hoy - a.entregadas_hoy,
  );
  return (
    <>
      {motoristas.length ? (
        <ul className="empresa-actividad-lista">
          {motoristas.map(({ repartidor, entregadas_hoy }) => (
            <li key={repartidor.id}>
              <div className="empresa-actividad-persona">
                <span className="avatar" aria-hidden="true">
                  {repartidor.nombres.charAt(0)}
                  {repartidor.apellidos.charAt(0)}
                </span>
                <span>
                  {repartidor.nombres} {repartidor.apellidos}
                </span>
              </div>
              <span className="empresa-actividad-total">
                <strong>{numero(entregadas_hoy)}</strong>
                <small>{entregadas_hoy === 1 ? "entrega" : "entregas"}</small>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <Vacio
          titulo="Sin entregas atribuidas a motoristas"
          texto="Aquí aparece el total de cada motorista al completar entregas."
        />
      )}
      {resumen.entregas_sin_motorista > 0 && (
        <p className="panel-nota">
          {numero(resumen.entregas_sin_motorista)}{" "}
          {resumen.entregas_sin_motorista === 1
            ? "entrega sin motorista identificado"
            : "entregas sin motorista identificado"}
        </p>
      )}
    </>
  );
}

function ServiciosEmpresa({
  servicios,
}: {
  servicios: ResumenOperativoEmpresa["servicios_activos"];
}) {
  const paradas = [...servicios]
    .sort((a, b) => a.parada.orden - b.parada.orden)
    .slice(0, 6);
  return (
    <ul
      className="empresa-actividad-lista empresa-destinos"
      aria-label="Paradas en curso"
    >
      {paradas.map(({ parada, repartidor }) => {
        const etapa =
          parada.tipo === "RECOLECCION"
            ? "Recogida en"
            : parada.tipo === "ENVIO_ESPECIAL"
              ? "Envío especial a"
              : "Entrega en";
        return (
          <li key={parada.solicitud_id}>
            <span className="empresa-destino-icono">
              <MapPin size={18} aria-hidden="true" />
            </span>
            <div>
              <small>{etapa}</small>
              <strong>
                {parada.ubicacion?.nombre ??
                  parada.destino_especial ??
                  "Por confirmar"}
              </strong>
              <small>
                {repartidor.nombres} {repartidor.apellidos}
              </small>
            </div>
            <div className="empresa-destino-orden">
              <strong>{parada.numero_solicitud}</strong>
              <small>
                {estadosSolicitud[parada.estado_solicitud] ??
                  parada.estado_solicitud}
              </small>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function DestinosEntregados({ resumen }: { resumen: ResumenOperativoEmpresa }) {
  return (
    <ul
      className="empresa-actividad-lista empresa-destinos"
      aria-label="Entregas completadas"
    >
      {resumen.destinos_completados.map((entrega) => (
        <li key={entrega.solicitud_id}>
          <span className="empresa-destino-icono">
            <MapPin size={18} aria-hidden="true" />
          </span>
          <div>
            <small>Entrega completada</small>
            <strong>
              {entrega.destino?.nombre ??
                entrega.destino_especial ??
                "Sin destino registrado"}
            </strong>
            <small>
              {entrega.repartidor
                ? `${entrega.repartidor.nombres} ${entrega.repartidor.apellidos}`
                : "Sin motorista identificado"}
            </small>
          </div>
          <div className="empresa-destino-orden">
            <strong>{entrega.numero_solicitud}</strong>
            <small>
              <time dateTime={entrega.entregada_en}>
                {fechaHora(
                  entrega.entregada_en,
                  resumen.zona_horaria_operativa,
                )}
              </time>
            </small>
          </div>
        </li>
      ))}
    </ul>
  );
}
