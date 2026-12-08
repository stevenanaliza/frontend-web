import { useState, type FormEvent } from "react";
import { useAuth } from "./auth";
import { GraficoEntregas } from "./GraficoEntregas";
import {
  Cargando,
  ErrorVista,
  Panel,
  Vacio,
  fecha,
  numero,
  useConsulta,
} from "./componentes";
import { fechaHonduras } from "./ordenes-evidencias";
import { empresaDeConsulta } from "./permisos";
import { useEsperaReintento } from "./useEsperaReintento";
import { milisegundosPorDia, viajesPorMotorista } from "./viajes-por-motorista";

type IntervaloViajes = { desde: string; hasta: string };

function periodosRapidos(hoy: string) {
  const fechaHoy = new Date(`${hoy}T00:00:00Z`);
  const anio = fechaHoy.getUTCFullYear();
  const mes = fechaHoy.getUTCMonth();
  const fechaIso = (fecha: Date) => fecha.toISOString().slice(0, 10);
  return [
    {
      etiqueta: "Últimos 7 días",
      desde: fechaIso(new Date(fechaHoy.getTime() - 6 * milisegundosPorDia)),
      hasta: hoy,
    },
    { etiqueta: "Este mes", desde: `${hoy.slice(0, 7)}-01`, hasta: hoy },
    {
      etiqueta: "Mes anterior",
      desde: fechaIso(new Date(Date.UTC(anio, mes - 1, 1))),
      hasta: fechaIso(new Date(Date.UTC(anio, mes, 0))),
    },
  ];
}

export function GraficaViajes() {
  const { perfil } = useAuth();
  const empresa = empresaDeConsulta(perfil);
  const [hoy] = useState(() => fechaHonduras(new Date()));
  const [borrador, setBorrador] = useState({ desde: hoy, hasta: hoy });
  const [intervalo, setIntervalo] = useState<IntervaloViajes | null>(borrador);
  const [rangoInvalido, setRangoInvalido] = useState(false);
  const comparacion = useConsulta(
    (signal) =>
      intervalo
        ? viajesPorMotorista(intervalo.desde, intervalo.hasta, empresa, signal)
        : Promise.resolve(null),
    intervalo
      ? `viajes:${empresa}:${intervalo.desde}:${intervalo.hasta}`
      : "viajes-inactivo",
  );
  const consultando = intervalo !== null && comparacion.cargando;
  const espera = useEsperaReintento(comparacion.error);
  const dias = intervalo
    ? (Date.parse(intervalo.hasta) - Date.parse(intervalo.desde)) /
        milisegundosPorDia +
      1
    : 0;
  const ranking = comparacion.datos;
  const total =
    ranking?.reduce((suma, motorista) => suma + motorista.entregas, 0) ?? 0;

  function comparar({ desde, hasta }: IntervaloViajes) {
    if (consultando || espera) return;
    if (desde > hasta) {
      setRangoInvalido(true);
      return;
    }
    setRangoInvalido(false);
    if (intervalo?.desde === desde && intervalo.hasta === hasta)
      comparacion.recargar();
    else setIntervalo({ desde, hasta });
  }

  function consultar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    comparar(borrador);
  }

  return (
    <Panel titulo="Viajes por motorista" className="reporte-viajes">
      <div className="reporte-viajes-contenido">
        <p className="reporte-viajes-definicion">
          Cada viaje corresponde a una solicitud entregada.
        </p>
        <form onSubmit={consultar} onChange={() => setRangoInvalido(false)}>
          <div
            className="reporte-viajes-atajos"
            role="group"
            aria-label="Períodos rápidos"
          >
            {periodosRapidos(hoy).map(({ etiqueta, desde, hasta }) => (
              <button
                key={etiqueta}
                type="button"
                className="boton secundario"
                disabled={consultando || Boolean(espera)}
                onClick={() => {
                  const periodo = { desde, hasta };
                  setBorrador(periodo);
                  comparar(periodo);
                }}
              >
                {etiqueta}
              </button>
            ))}
          </div>
          <div className="reporte-viajes-filtros">
            <label htmlFor="viajes-desde">
              Desde
              <input
                id="viajes-desde"
                name="desde"
                type="date"
                value={borrador.desde}
                onChange={(e) =>
                  setBorrador({ ...borrador, desde: e.target.value })
                }
                max={hoy}
                required
              />
            </label>
            <label htmlFor="viajes-hasta">
              Hasta
              <input
                id="viajes-hasta"
                name="hasta"
                type="date"
                value={borrador.hasta}
                onChange={(e) =>
                  setBorrador({ ...borrador, hasta: e.target.value })
                }
                max={hoy}
                required
                aria-invalid={rangoInvalido || undefined}
                aria-describedby={
                  rangoInvalido ? "viajes-error-rango" : undefined
                }
              />
            </label>
            <button
              type="submit"
              className="boton primario"
              disabled={consultando || Boolean(espera)}
            >
              Comparar
            </button>
            {consultando && (
              <button
                type="button"
                className="boton secundario"
                onClick={() => setIntervalo(null)}
              >
                Cancelar
              </button>
            )}
          </div>
          {rangoInvalido && (
            <p
              id="viajes-error-rango"
              className="reporte-viajes-error"
              role="alert"
            >
              La fecha Hasta debe ser igual o posterior a Desde.
            </p>
          )}
        </form>

        {consultando ? (
          <Cargando texto="Consultando entregas…" />
        ) : comparacion.error ? (
          <ErrorVista
            error={comparacion.error}
            reintentar={comparacion.recargar}
          />
        ) : (
          intervalo &&
          ranking && (
            <>
              <div className="reporte-viajes-resumen" role="status">
                <span>
                  <time dateTime={intervalo.desde}>
                    {fecha(intervalo.desde)}
                  </time>
                  {intervalo.desde !== intervalo.hasta && (
                    <>
                      {" "}
                      al{" "}
                      <time dateTime={intervalo.hasta}>
                        {fecha(intervalo.hasta)}
                      </time>
                    </>
                  )}
                </span>
                <strong>
                  Total del período · {numero(total)}{" "}
                  {total === 1 ? "entrega completada" : "entregas completadas"}
                </strong>
              </div>
              {ranking.length ? (
                <GraficoEntregas
                  ranking={ranking}
                  desde={intervalo.desde}
                  dias={dias}
                />
              ) : (
                <Vacio
                  titulo="Sin entregas en este período"
                  texto="Elige otras fechas para comparar las entregas."
                />
              )}
            </>
          )
        )}
      </div>
    </Panel>
  );
}
