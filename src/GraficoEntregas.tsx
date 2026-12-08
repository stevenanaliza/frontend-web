import { useEffect, useId, useMemo, useRef, useState } from "react";
import { fecha, numero } from "./componentes";
import {
  milisegundosPorDia,
  type SerieMotorista,
} from "./viajes-por-motorista";

const coloresSerie = [
  "--brand-red",
  "--primary",
  "--success",
  "--warning",
  "--reporte-serie-violeta",
  "--reporte-serie-turquesa",
  "--reporte-serie-magenta",
];
const trazosSerie = [
  { lienzo: [], muestra: "solid" },
  { lienzo: [8, 4], muestra: "dashed" },
  { lienzo: [2, 4], muestra: "dotted" },
] as const;

type SerieGrafico = SerieMotorista & {
  color: string;
  trazo: (typeof trazosSerie)[number];
};

function entregasHasta(serie: SerieMotorista, dia: number) {
  let total = 0;
  for (const punto of serie.actividad) {
    if (punto.dia > dia) break;
    total = punto.acumuladas;
  }
  return total;
}

function dibujar(
  lienzo: HTMLCanvasElement,
  series: SerieGrafico[],
  inicio: number,
  dias: number,
  diaElegido: number,
) {
  const ancho = lienzo.clientWidth;
  const alto = lienzo.clientHeight;
  const contexto = lienzo.getContext("2d");
  if (!ancho || !alto || !contexto) return;

  const escala = window.devicePixelRatio;
  const anchoReal = Math.round(ancho * escala);
  const altoReal = Math.round(alto * escala);
  if (lienzo.width !== anchoReal) lienzo.width = anchoReal;
  if (lienzo.height !== altoReal) lienzo.height = altoReal;
  contexto.setTransform(escala, 0, 0, escala, 0, 0);
  contexto.clearRect(0, 0, ancho, alto);

  const estilo = getComputedStyle(lienzo);
  const color = (token: string) => estilo.getPropertyValue(token).trim();
  contexto.font = `12px ${estilo.fontFamily}`;
  contexto.lineCap = "round";
  contexto.lineJoin = "round";
  contexto.setLineDash([]);

  const maximo = series.reduce(
    (mayor, serie) => Math.max(mayor, serie.entregas),
    1,
  );
  const paso = Math.max(1, Math.ceil(maximo / 4));
  const tope = Math.ceil(maximo / paso) * paso;
  const izquierda = Math.max(32, contexto.measureText(numero(tope)).width + 16);
  const derecha = ancho - 20;
  const arriba = 18;
  const abajo = alto - 35;
  const x = (dia: number) =>
    izquierda + ((dia + 0.5) / dias) * (derecha - izquierda);
  const y = (entregas: number) => abajo - (entregas / tope) * (abajo - arriba);
  const linea = (x1: number, y1: number, x2: number, y2: number) => {
    contexto.beginPath();
    contexto.moveTo(x1, y1);
    contexto.lineTo(x2, y2);
    contexto.stroke();
  };

  contexto.fillStyle = color("--muted");
  contexto.lineWidth = 1;
  contexto.textAlign = "right";
  contexto.textBaseline = "middle";
  for (let valor = 0; valor <= tope; valor += paso) {
    contexto.strokeStyle = color(valor ? "--border" : "--control-border");
    linea(izquierda, y(valor), derecha, y(valor));
    contexto.fillText(numero(valor), izquierda - 8, y(valor));
  }
  contexto.strokeStyle = color("--control-border");
  linea(izquierda, arriba, izquierda, abajo);

  const formatearFecha = new Intl.DateTimeFormat("es-HN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  const marcas = Math.min(
    dias,
    7,
    Math.max(2, Math.floor((derecha - izquierda) / 90)),
  );
  contexto.textBaseline = "top";
  for (let i = 0; i < marcas; i++) {
    const dia = marcas === 1 ? 0 : Math.round((i * (dias - 1)) / (marcas - 1));
    contexto.textAlign =
      marcas === 1
        ? "center"
        : i === 0
          ? "left"
          : i === marcas - 1
            ? "right"
            : "center";
    contexto.fillText(
      formatearFecha.format(inicio + dia * milisegundosPorDia),
      x(dia),
      abajo + 10,
    );
  }

  contexto.strokeStyle = color("--control-border");
  contexto.setLineDash([3, 4]);
  linea(x(diaElegido), arriba, x(diaElegido), abajo);

  series.forEach((serie) => {
    const colorSerie = color(serie.color);
    contexto.strokeStyle = colorSerie;
    contexto.lineWidth = 2.5;
    contexto.setLineDash([...serie.trazo.lienzo]);
    contexto.beginPath();
    contexto.moveTo(izquierda, abajo);
    let total = 0;
    for (const punto of serie.actividad) {
      contexto.lineTo(x(punto.dia), y(total));
      total = punto.acumuladas;
      contexto.lineTo(x(punto.dia), y(total));
    }
    contexto.lineTo(derecha, y(total));
    contexto.stroke();

    contexto.fillStyle = colorSerie;
    contexto.beginPath();
    contexto.arc(
      x(diaElegido),
      y(entregasHasta(serie, diaElegido)),
      4,
      0,
      Math.PI * 2,
    );
    contexto.fill();
  });
}

export function GraficoEntregas({
  ranking,
  desde,
  dias,
}: {
  ranking: SerieMotorista[];
  desde: string;
  dias: number;
}) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const id = useId();
  const [seleccion, setSeleccion] = useState<Set<string>>(() => new Set());
  const [diaElegido, setDiaElegido] = useState(dias - 1);
  const motoristas = useMemo(
    () =>
      ranking.map((motorista, indice): SerieGrafico => ({
        ...motorista,
        color: coloresSerie[indice % coloresSerie.length],
        trazo: trazosSerie[indice % trazosSerie.length],
      })),
    [ranking],
  );
  const seleccionados = useMemo(
    () => motoristas.filter(({ id }) => seleccion.has(id)),
    [motoristas, seleccion],
  );
  const series = seleccionados.length ? seleccionados : motoristas;
  const totalSeleccionado = seleccionados.reduce(
    (suma, m) => suma + m.entregas,
    0,
  );
  const inicio = Date.parse(desde);
  const fechaElegida = new Date(inicio + diaElegido * milisegundosPorDia)
    .toISOString()
    .slice(0, 10);

  function alternar(motoristaId: string, marcado: boolean) {
    setSeleccion((actual) => {
      const siguiente = new Set(actual);
      if (marcado) siguiente.add(motoristaId);
      else siguiente.delete(motoristaId);
      return siguiente;
    });
  }

  useEffect(() => {
    const elemento = lienzo.current;
    if (!elemento) return;
    const pintar = () => dibujar(elemento, series, inicio, dias, diaElegido);
    const observador = new ResizeObserver(pintar);
    const tema = window.matchMedia("(prefers-color-scheme: dark)");
    observador.observe(elemento);
    tema.addEventListener("change", pintar);
    pintar();
    return () => {
      observador.disconnect();
      tema.removeEventListener("change", pintar);
    };
  }, [series, inicio, dias, diaElegido]);

  return (
    <figure className="reporte-grafico">
      <figcaption className="reporte-grafico-cabecera">
        <h3>Entregas acumuladas</h3>
        <span id={`${id}-series`} aria-live="polite">
          {seleccionados.length
            ? `${numero(series.length)} de ${numero(motoristas.length)} motoristas`
            : `Todos los motoristas (${numero(series.length)})`}
        </span>
      </figcaption>
      {seleccionados.length > 0 && (
        <p className="reporte-grafico-total" aria-live="polite">
          Total de la selección · {numero(totalSeleccionado)}{" "}
          {totalSeleccionado === 1 ? "entrega" : "entregas"}
        </p>
      )}
      <canvas
        ref={lienzo}
        className="reporte-grafico-lienzo"
        role="img"
        aria-label="Gráfico de líneas de entregas acumuladas por fecha"
        aria-describedby={`${id}-series`}
      />
      {dias > 1 && (
        <div className="reporte-grafico-fecha">
          <label htmlFor={`${id}-dia`}>Día del gráfico</label>
          <input
            id={`${id}-dia`}
            type="range"
            min={0}
            max={dias - 1}
            value={diaElegido}
            aria-valuetext={fecha(fechaElegida)}
            onChange={(event) => setDiaElegido(event.target.valueAsNumber)}
          />
          <time dateTime={fechaElegida}>{fecha(fechaElegida)}</time>
        </div>
      )}
      <div role="group" aria-labelledby={`${id}-motoristas`}>
        <div className="reporte-grafico-filtro">
          <p id={`${id}-motoristas`}>
            Selecciona los motoristas que quieres comparar
          </p>
          <button
            type="button"
            className="boton secundario"
            disabled={!seleccionados.length}
            onClick={() => setSeleccion(new Set())}
          >
            Ver todos
          </button>
        </div>
        <ol
          className="reporte-grafico-leyenda"
          role="list"
          aria-label="Motoristas por entregas completadas"
        >
          {motoristas.map((motorista, indice) => {
            const entregas = entregasHasta(motorista, diaElegido);
            const nombreId = `${id}-motorista-${indice}`;
            const entregasId = `${id}-entregas-${indice}`;
            return (
              <li key={motorista.id}>
                <label className="reporte-grafico-opcion">
                  <input
                    type="checkbox"
                    checked={seleccion.has(motorista.id)}
                    onChange={(evento) =>
                      alternar(motorista.id, evento.target.checked)
                    }
                    aria-labelledby={nombreId}
                    aria-describedby={entregasId}
                  />
                  <span
                    aria-hidden="true"
                    className="reporte-grafico-muestra"
                    style={{
                      borderColor: `var(${motorista.color})`,
                      borderTopStyle: motorista.trazo.muestra,
                    }}
                  />
                  <strong id={nombreId} className="reporte-viajes-motorista">
                    {motorista.nombre}
                  </strong>
                  <span id={entregasId} className="reporte-viajes-cantidad">
                    {numero(entregas)} {entregas === 1 ? "entrega" : "entregas"}
                  </span>
                </label>
              </li>
            );
          })}
        </ol>
      </div>
    </figure>
  );
}
